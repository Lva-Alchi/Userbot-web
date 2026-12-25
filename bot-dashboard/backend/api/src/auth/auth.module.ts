import { Global, Module } from '@nestjs/common'
import { AuthController } from './auth.controller'
import { GoogleAuthService } from './google-auth.service'
import { SessionService } from './session.service'
import { AuthGuard } from './auth.guard'
import { RolesGuard } from './roles.guard'
import { CsrfGuard } from './csrf.guard'

@Global()
@Module({
  controllers: [AuthController],
  providers: [SessionService, GoogleAuthService, AuthGuard, RolesGuard, CsrfGuard],
  exports: [SessionService, GoogleAuthService, AuthGuard, RolesGuard, CsrfGuard],
})
export class AuthModule {}
