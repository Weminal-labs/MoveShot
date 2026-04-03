import { Room, Client } from 'colyseus';

export class LobbyRoom extends Room {
  maxClients = 20;

  onCreate(): void {
    this.setMetadata({ name: 'Lobby' });
  }

  onJoin(client: Client): void {
    console.log(`[lobby] ${client.sessionId} joined`);
  }

  onLeave(client: Client): void {
    console.log(`[lobby] ${client.sessionId} left`);
  }
}
