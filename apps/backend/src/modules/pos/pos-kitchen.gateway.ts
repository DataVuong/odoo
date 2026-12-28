import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';

export interface KitchenOrderPayload {
  orderId: string;
  code: string;
  companyId: string;
  tableId?: string | null;
  tableName?: string | null;
  kitchenStatus: string;
  lines: Array<{ name: string; quantity: number; note?: string | null }>;
  createdAt: string;
}

@WebSocketGateway({
  namespace: '/pos-kitchen',
  cors: { origin: '*' },
})
export class PosKitchenGateway {
  @WebSocketServer()
  server?: Server;

  @SubscribeMessage('kitchen.join')
  handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { companyId: string },
  ): { joined: string } {
    const room = `company:${data.companyId}`;
    void client.join(room);
    return { joined: room };
  }

  emitNewKitchenOrder(payload: KitchenOrderPayload): void {
    this.server
      ?.to(`company:${payload.companyId}`)
      .emit('kitchen.order.new', payload);
  }

  emitKitchenStatusUpdate(payload: {
    companyId: string;
    orderId: string;
    kitchenStatus: string;
  }): void {
    this.server
      ?.to(`company:${payload.companyId}`)
      .emit('kitchen.order.status', payload);
  }
}
