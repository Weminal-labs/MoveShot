/** Client → Server message types */
export const enum ClientMsg {
  Input = 'input',
  Ready = 'ready',
  BotAccept = 'bot_accept',
}

/** Server → Client message types */
export const enum ServerMsg {
  GameState = 'gameState',
  RoundStart = 'roundStart',
  RoundEnd = 'roundEnd',
  MatchEnd = 'matchEnd',
  Error = 'error',
  BotOffer = 'bot_offer',
  BotJoined = 'bot_joined',
  Welcome = 'welcome',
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
