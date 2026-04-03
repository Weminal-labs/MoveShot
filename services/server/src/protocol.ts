/** Client → Server message types */
export const enum ClientMsg {
  Input = 'input',
  Ready = 'ready',
}

/** Server → Client message types */
export const enum ServerMsg {
  GameState = 'gameState',
  RoundStart = 'roundStart',
  RoundEnd = 'roundEnd',
  MatchEnd = 'matchEnd',
  Error = 'error',
}

export interface InputPayload {
  left: boolean;
  right: boolean;
  jump: boolean;
  shoot: boolean;
  interact: boolean;
  aimAngle: number;
  tick: number; // client tick for reconciliation
}
