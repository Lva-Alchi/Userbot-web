import { Global, Module } from '@nestjs/common'
import { EventsBridge } from './events.bridge'

@Global()
@Module({
  providers: [EventsBridge],
  exports: [EventsBridge],
})
export class EventsModule {}
