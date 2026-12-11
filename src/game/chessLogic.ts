export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface ChessPiece {
  type: PieceType;
  color: PieceColor;
}

export interface Coord {
  r: number;
  c: number;
}

export interface ChessMove {
  from: Coord;
  to: Coord;
  promotion?: Exclude<PieceType, 'p' | 'k'>;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessState {
  board: (ChessPiece | null)[][];
  turn: PieceColor;
  castling: CastlingRights;
  enPassant: Coord | null;
  capturedW: ChessPiece[];
  capturedB: ChessPiece[];
  status: 'playing' | 'check' | 'checkmate' | 'stalemate';
  winner: PieceColor | 'draw' | null;
  lastMove: { from: Coord; to: Coord } | null;
  halfMoves: number;
}

export function createInitialChessState(): ChessState {
  const emptyRow = () => Array<ChessPiece | null>(8).fill(null);
  const board: (ChessPiece | null)[][] = Array.from({ length: 8 }, emptyRow);

  const backRank: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    board[0][c] = { type: backRank[c], color: 'b' };
    board[1][c] = { type: 'p', color: 'b' };
    board[6][c] = { type: 'p', color: 'w' };
    board[7][c] = { type: backRank[c], color: 'w' };
  }

  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    capturedW: [],
    capturedB: [],
    status: 'playing',
    winner: null,
    lastMove: null,
    halfMoves: 0,
  };
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function cloneBoard(board: (ChessPiece | null)[][]): (ChessPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function isSquareAttacked(
  board: (ChessPiece | null)[][],
  targetR: number,
  targetC: number,
  byColor: PieceColor,
): boolean {
  // Pawn attacks
  const pawnDir = byColor === 'w' ? 1 : -1; // Pawn of byColor attacks from targetR + pawnDir
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function findKing(board: (ChessPiece | null)[][], color: PieceColor): Coord | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { r, c };
      }
    }
  }
  return null;
}

export function isInCheck(board: (ChessPiece | null)[][], color: PieceColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king.r, king.c, color === 'w' ? 'b' : 'w');
}

function getPseudoMovesForSquare(state: ChessState, r: number, c: number): ChessMove[] {
  const piece = state.board[r][c];
  if (!piece) return [];
  const moves: ChessMove[] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const pushPawnMove = (toR: number, toC: number, isEnPassant = false) => {
      if (toR === promoRow) {
        moves.push({ from: { r, c }, to: { r: toR, c: toC }, promotion: 'q' });
        moves.push({ from: { r, c }, to: { r: toR, c: toC }, promotion: 'r' });
        moves.push({ from: { r, c }, to: { r: toR, c: toC }, promotion: 'b' });
        moves.push({ from: { r, c }, to: { r: toR, c: toC }, promotion: 'n' });
      } else {
        moves.push({ from: { r, c }, to: { r: toR, c: toC }, isEnPassant });
      }
    };

    if (inBounds(r + dir, c) && !state.board[r + dir][c]) {
      pushPawnMove(r + dir, c);
      if (r === startRow && !state.board[r + 2 * dir][c]) {
        moves.push({ from: { r, c }, to: { r: r + 2 * dir, c } });
      }
    }

    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (target && target.color === enemy) {
        pushPawnMove(nr, nc);
      } else if (state.enPassant && state.enPassant.r === nr && state.enPassant.c === nc) {
        pushPawnMove(nr, nc, true);
      }
    }
  } else if (piece.type === 'n') {
    const offsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of offsets) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target || target.color === enemy) {
        moves.push({ from: { r, c }, to: { r: nr, c: nc } });
      }
    }
  } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs: number[][] = [];
    if (piece.type === 'b' || piece.type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === 'r' || piece.type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = state.board[nr][nc];
        if (!target) {
          moves.push({ from: { r, c }, to: { r: nr, c: nc } });
        } else {
          if (target.color === enemy) {
            moves.push({ from: { r, c }, to: { r: nr, c: nc } });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const target = state.board[nr][nc];
        if (!target || target.color === enemy) {
          moves.push({ from: { r, c }, to: { r: nr, c: nc } });
        }
      }
    }

    // Castling
    const homeRow = piece.color === 'w' ? 7 : 0;
    if (r === homeRow && c === 4 && !isInCheck(state.board, piece.color)) {
      const canK = piece.color === 'w' ? state.castling.wK : state.castling.bK;
      const canQ = piece.color === 'w' ? state.castling.wQ : state.castling.bQ;

      if (
        canK &&
        !state.board[homeRow][5] &&
        !state.board[homeRow][6] &&
        state.board[homeRow][7]?.type === 'r' &&
        state.board[homeRow][7]?.color === piece.color &&
        !isSquareAttacked(state.board, homeRow, 5, enemy) &&
        !isSquareAttacked(state.board, homeRow, 6, enemy)
      ) {
        moves.push({ from: { r, c }, to: { r: homeRow, c: 6 }, isCastle: 'K' });
      }

      if (
        canQ &&
        !state.board[homeRow][3] &&
        !state.board[homeRow][2] &&
        !state.board[homeRow][1] &&
        state.board[homeRow][0]?.type === 'r' &&
        state.board[homeRow][0]?.color === piece.color &&
        !isSquareAttacked(state.board, homeRow, 3, enemy) &&
        !isSquareAttacked(state.board, homeRow, 2, enemy)
      ) {
        moves.push({ from: { r, c }, to: { r: homeRow, c: 2 }, isCastle: 'Q' });
      }
    }
  }

  return moves;
}

function applyRawMoveToBoard(board: (ChessPiece | null)[][], move: ChessMove): ChessPiece | null {
  const piece = board[move.from.r][move.from.c];
  if (!piece) return null;

  let captured = board[move.to.r][move.to.c];

  if (move.isEnPassant) {
    const capRow = move.from.r;
    captured = board[capRow][move.to.c];
    board[capRow][move.to.c] = null;
  }

  board[move.from.r][move.from.c] = null;
  board[move.to.r][move.to.c] = move.promotion
    ? { type: move.promotion, color: piece.color }
    : { ...piece };

  if (move.isCastle === 'K') {
    const rook = board[move.from.r][7];
    board[move.from.r][7] = null;
    board[move.from.r][5] = rook;
  } else if (move.isCastle === 'Q') {
    const rook = board[move.from.r][0];
    board[move.from.r][0] = null;
    board[move.from.r][3] = rook;
  }

  return captured;
}

export function getLegalMovesForSquare(state: ChessState, r: number, c: number): ChessMove[] {
  const piece = state.board[r][c];
  if (!piece || piece.color !== state.turn) return [];
  const pseudo = getPseudoMovesForSquare(state, r, c);
  return pseudo.filter((move) => {
    const testBoard = cloneBoard(state.board);
    applyRawMoveToBoard(testBoard, move);
    return !isInCheck(testBoard, piece.color);
  });
}

export function getAllLegalMoves(state: ChessState, color = state.turn): ChessMove[] {
  const all: ChessMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        const pseudo = getPseudoMovesForSquare(state, r, c);
        for (const m of pseudo) {
          const testBoard = cloneBoard(state.board);
          applyRawMoveToBoard(testBoard, m);
          if (!isInCheck(testBoard, color)) all.push(m);
        }
      }
    }
  }
  return all;
}

export function applyChessMove(state: ChessState, move: ChessMove): ChessState {
  const movingPiece = state.board[move.from.r][move.from.c];
  if (!movingPiece) return state;

  const nextBoard = cloneBoard(state.board);
  const captured = applyRawMoveToBoard(nextBoard, move);

  const castling = { ...state.castling };
  if (movingPiece.type === 'k') {
    if (movingPiece.color === 'w') {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
  }
  if (movingPiece.type === 'r') {
    if (move.from.r === 7 && move.from.c === 0) castling.wQ = false;
    if (move.from.r === 7 && move.from.c === 7) castling.wK = false;
    if (move.from.r === 0 && move.from.c === 0) castling.bQ = false;
    if (move.from.r === 0 && move.from.c === 7) castling.bK = false;
  }
  if (captured?.type === 'r') {
    if (move.to.r === 7 && move.to.c === 0) castling.wQ = false;
    if (move.to.r === 7 && move.to.c === 7) castling.wK = false;
    if (move.to.r === 0 && move.to.c === 0) castling.bQ = false;
    if (move.to.r === 0 && move.to.c === 7) castling.bK = false;
  }

  let nextEnPassant: Coord | null = null;
  if (movingPiece.type === 'p' && Math.abs(move.to.r - move.from.r) === 2) {
    nextEnPassant = { r: (move.from.r + move.to.r) / 2, c: move.from.c };
  }

  const capturedW = [...state.capturedW];
  const capturedB = [...state.capturedB];
  if (captured) {
    if (captured.color === 'w') capturedW.push(captured);
    else capturedB.push(captured);
  }

  const nextTurn: PieceColor = state.turn === 'w' ? 'b' : 'w';
  const tempState: ChessState = {
    board: nextBoard,
    turn: nextTurn,
    castling,
    enPassant: nextEnPassant,
    capturedW,
    capturedB,
    status: 'playing',
    winner: null,
    lastMove: { from: move.from, to: move.to },
    halfMoves: captured || movingPiece.type === 'p' ? 0 : state.halfMoves + 1,
  };

  const oppMoves = getAllLegalMoves(tempState, nextTurn);
  const inCheck = isInCheck(nextBoard, nextTurn);

  if (oppMoves.length === 0) {
    if (inCheck) {
      tempState.status = 'checkmate';
      tempState.winner = state.turn;
    } else {
      tempState.status = 'stalemate';
      tempState.winner = 'draw';
    }
  } else if (inCheck) {
    tempState.status = 'check';
  }

  return tempState;
}

const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluateBoard(state: ChessState, botColor: PieceColor): number {
  if (state.status === 'checkmate') {
    return state.winner === botColor ? 100000 : -100000;
  }
  if (state.status === 'stalemate') return 0;

  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      // Central control bonus
      const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
      const centerBonus = p.type !== 'k' ? (7 - centerDist) * 4 : 0;
      const val = PIECE_VALUES[p.type] + centerBonus;
      score += p.color === botColor ? val : -val;
    }
  }
  return score;
}

export function pickBestBotMove(state: ChessState, difficulty: 'easy' | 'smart' = 'smart'): ChessMove | null {
  const moves = getAllLegalMoves(state, state.turn);
  if (moves.length === 0) return null;

  // Prefer Queen promotion when evaluating
  const filtered = moves.filter((m) => !m.promotion || m.promotion === 'q');
  const pool = filtered.length > 0 ? filtered : moves;

  if (difficulty === 'easy') {
    const captures = pool.filter((m) => state.board[m.to.r][m.to.c] !== null);
    if (captures.length > 0 && Math.random() < 0.7) {
      return captures[Math.floor(Math.random() * captures.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const botColor = state.turn;
  let bestScore = -Infinity;
  let bestMoves: ChessMove[] = [];

  for (const m of pool) {
    const after1 = applyChessMove(state, m);
    let score: number;
    if (after1.status === 'checkmate') {
      score = 100000;
    } else {
      // 1-ply opponent best reply
      const replies = getAllLegalMoves(after1, after1.turn).filter((r) => !r.promotion || r.promotion === 'q');
      if (replies.length === 0) {
        score = evaluateBoard(after1, botColor);
      } else {
        let worstReply = Infinity;
        // Sample captures & checks first to stay fast (<15ms)
        const ordered = replies
          .sort((a, b) => (after1.board[b.to.r][b.to.c] ? 1 : 0) - (after1.board[a.to.r][a.to.c] ? 1 : 0))
          .slice(0, 18);
        for (const r of ordered) {
          const after2 = applyChessMove(after1, r);
          const eval2 = evaluateBoard(after2, botColor);
          if (eval2 < worstReply) worstReply = eval2;
        }
        score = worstReply;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [m];
    } else if (score === bestScore) {
      bestMoves.push(m);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
