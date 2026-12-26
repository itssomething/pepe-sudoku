(() => {
  'use strict';

  const STORAGE_KEY = 'pepe-sudoku:v1';
  const HISTORY_LIMIT = 300;
  const $ = (id) => document.getElementById(id);

  const boardEl = $('board');
  const padEl = $('pad');
  const difficultyEl = $('difficulty');
  const notesBtn = $('notes');
  const cells = [];
  const padButtons = [];

  let state = null;
  let history = [];

  function freshState(difficulty) {
    const { puzzle, solution } = Sudoku.generate(difficulty);
    return {
      difficulty,
      puzzle,
      solution,
      values: puzzle.slice(),
      notes: new Array(81).fill(0),
      selected: -1,
      notesMode: false,
      mistakes: 0,
      hints: 0,
      seconds: 0,
      done: false,
    };
  }

  function isGrid(value) {
    return Array.isArray(value) && value.length === 81 && value.every(Number.isInteger);
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && isGrid(saved.puzzle) && isGrid(saved.solution) && isGrid(saved.values) && isGrid(saved.notes)) {
        const steps = Array.isArray(saved.history) ? saved.history : [];
        history = steps.filter((step) => step && isGrid(step.values) && isGrid(step.notes));
        delete saved.history;
        return saved;
      }
    } catch (_) {
      // Unreadable or blocked storage means the player starts a new game.
    }
    return null;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, history }));
    } catch (_) {
      // The game still works when storage is unavailable; it only loses resume.
    }
  }

  function newGame(difficulty) {
    state = freshState(difficulty);
    history = [];
    commit();
  }

  function snapshot() {
    history.push({ values: state.values.slice(), notes: state.notes.slice() });
    if (history.length > HISTORY_LIMIT) history.shift();
  }

  function commit() {
    if (!state.done && state.values.every((d, i) => d === state.solution[i])) {
      state.done = true;
      state.selected = -1;
    }
    save();
    render();
  }

  function editable(i) {
    return !state.done && i >= 0 && !state.puzzle[i];
  }

  function enterDigit(d) {
    const i = state.selected;
    if (!editable(i)) return;
    const bit = 1 << (d - 1);
    if (state.notesMode) {
      if (state.values[i]) return;
      snapshot();
      state.notes[i] ^= bit;
    } else {
      if (state.values[i] === d) return;
      snapshot();
      state.values[i] = d;
      state.notes[i] = 0;
      if (d === state.solution[i]) {
        for (const p of Sudoku.PEERS[i]) state.notes[p] &= ~bit;
      } else {
        state.mistakes++;
      }
    }
    commit();
  }

  function erase() {
    const i = state.selected;
    if (!editable(i) || (!state.values[i] && !state.notes[i])) return;
    snapshot();
    state.values[i] = 0;
    state.notes[i] = 0;
    commit();
  }

  function undo() {
    if (state.done || !history.length) return;
    const previous = history.pop();
    state.values = previous.values;
    state.notes = previous.notes;
    commit();
  }

  // Fills the selected cell with its correct digit. If the selected cell is
  // already correct or nothing is selected, it fills a random unsolved cell.
  function hint() {
    if (state.done) return;
    let i = state.selected;
    if (i < 0 || state.values[i] === state.solution[i]) {
      const open = [];
      for (let k = 0; k < 81; k++) if (state.values[k] !== state.solution[k]) open.push(k);
      if (!open.length) return;
      i = open[Math.floor(Math.random() * open.length)];
    }
    snapshot();
    const d = state.solution[i];
    state.values[i] = d;
    state.notes[i] = 0;
    for (const p of Sudoku.PEERS[i]) state.notes[p] &= ~(1 << (d - 1));
    state.hints++;
    state.selected = i;
    commit();
  }

  function select(i) {
    if (state.done) return;
    state.selected = i;
    save();
    render();
  }

  function moveSelection(dRow, dCol) {
    const i = state.selected < 0 ? 40 : state.selected;
    const row = (Sudoku.ROW[i] + dRow + 9) % 9;
    const col = (Sudoku.COL[i] + dCol + 9) % 9;
    select(row * 9 + col);
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderCell(i, conflicts) {
    const el = cells[i];
    const value = state.values[i];
    const selected = state.selected;
    const selectedValue = selected >= 0 ? state.values[selected] : 0;
    const given = state.puzzle[i] !== 0;

    el.className = 'cell';
    if (given) el.classList.add('given');
    if (selected >= 0 && i !== selected && Sudoku.PEERS[selected].includes(i)) el.classList.add('peer');
    if (value && value === selectedValue) el.classList.add('same');
    if (i === selected) el.classList.add('selected');
    if (conflicts.has(i)) el.classList.add('conflict');
    if (value && !given && value !== state.solution[i]) el.classList.add('error');

    el.textContent = '';
    if (value) {
      el.textContent = String(value);
    } else if (state.notes[i]) {
      const grid = document.createElement('span');
      grid.className = 'note-grid';
      for (let d = 1; d <= 9; d++) {
        const note = document.createElement('span');
        if (state.notes[i] & (1 << (d - 1))) note.textContent = String(d);
        grid.appendChild(note);
      }
      el.appendChild(grid);
    }

    const where = `Row ${Sudoku.ROW[i] + 1}, column ${Sudoku.COL[i] + 1}`;
    el.setAttribute('aria-label', value ? `${where}, ${value}${given ? ', given' : ''}` : `${where}, empty`);
    el.setAttribute('aria-selected', String(i === selected));
  }

  function render() {
    const conflicts = Sudoku.conflicts(state.values);
    for (let i = 0; i < 81; i++) renderCell(i, conflicts);

    const placed = new Array(10).fill(0);
    for (const d of state.values) placed[d]++;
    padButtons.forEach((button, index) => {
      const left = 9 - placed[index + 1];
      button.disabled = state.done || left <= 0;
      button.lastChild.textContent = String(Math.max(left, 0));
    });

    $('mistakes').textContent = String(state.mistakes);
    $('hints').textContent = String(state.hints);
    $('timer').textContent = formatTime(state.seconds);
    difficultyEl.value = state.difficulty;
    notesBtn.setAttribute('aria-pressed', String(state.notesMode));
    $('undo').disabled = state.done || !history.length;
    $('erase').disabled = state.done;
    $('hint').disabled = state.done;
    $('message').textContent = state.done
      ? `Solved in ${formatTime(state.seconds)} with ${state.mistakes} mistake${state.mistakes === 1 ? '' : 's'} and ${state.hints} hint${state.hints === 1 ? '' : 's'}.`
      : '';
  }

  function buildBoard() {
    for (let i = 0; i < 81; i++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.setAttribute('role', 'gridcell');
      cell.addEventListener('click', () => select(i));
      boardEl.appendChild(cell);
      cells.push(cell);
    }
    for (let d = 1; d <= 9; d++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.append(String(d), document.createElement('small'));
      button.setAttribute('aria-label', `Digit ${d}`);
      button.addEventListener('click', () => enterDigit(d));
      padEl.appendChild(button);
      padButtons.push(button);
    }
  }

  function toggleNotes() {
    state.notesMode = !state.notesMode;
    save();
    render();
  }

  function onKeyDown(event) {
    if (event.target instanceof HTMLSelectElement) return;
    const key = event.key;
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') {
      event.preventDefault();
      undo();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (key >= '1' && key <= '9') enterDigit(Number(key));
    else if (key === 'Backspace' || key === 'Delete' || key === '0') erase();
    else if (key === 'ArrowUp') moveSelection(-1, 0);
    else if (key === 'ArrowDown') moveSelection(1, 0);
    else if (key === 'ArrowLeft') moveSelection(0, -1);
    else if (key === 'ArrowRight') moveSelection(0, 1);
    else if (key.toLowerCase() === 'n') toggleNotes();
    else if (key.toLowerCase() === 'h') hint();
    else return;
    event.preventDefault();
  }

  function startTimer() {
    setInterval(() => {
      if (state.done || document.hidden) return;
      state.seconds++;
      $('timer').textContent = formatTime(state.seconds);
      if (state.seconds % 5 === 0) save();
    }, 1000);
  }

  buildBoard();
  $('new-game').addEventListener('click', () => newGame(difficultyEl.value));
  $('undo').addEventListener('click', undo);
  $('erase').addEventListener('click', erase);
  $('hint').addEventListener('click', hint);
  notesBtn.addEventListener('click', toggleNotes);
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
  });

  state = load();
  if (state) render();
  else newGame(difficultyEl.value);
  startTimer();
})();
