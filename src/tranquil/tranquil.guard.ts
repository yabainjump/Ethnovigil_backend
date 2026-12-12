import { CanActivate, ExecutionContext, Injectable, NotFoundException } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';

/**
 * Garde de la console d'administration (ADR-0032).
 *
 * Elle applique exactement les contrôles habituels — jeton signé et non expiré, compte actif, rôle relu en base —
 * en déléguant à `AuthGuard`, puis exige le rôle `admin`. Ce qui change est la réponse en cas de refus : un 404
 * identique à celui d'une adresse inexistante, jamais un 401 ni un 403, pour ne pas confirmer que ces routes
 * existent. Le nom `tranquil` n'est pas un secret — il figure dans le code que tout navigateur télécharge — et ne
 * protège donc rien par lui-même : la sécurité reste entièrement portée par les contrôles ci-dessous.
 */
@Injectable()
export class TranquilGuard implements CanActivate {
  constructor(private readonly authGuard: AuthGuard) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      await this.authGuard.canActivate(context);
    } catch {
      // Jeton absent, invalide, expiré, ou compte désactivé : la route se comporte comme si elle n'existait pas.
      throw new NotFoundException();
    }
    if (context.switchToHttp().getRequest<AuthenticatedRequest>().user?.role !== 'admin') throw new NotFoundException();
    return true;
  }
}
