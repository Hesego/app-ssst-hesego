import { Injectable } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';

/** argon2id hashing. Wrapped in a service so business logic can be unit-tested without the native module. */
@Injectable()
export class PasswordService {
  /** Hash used to spend the same time when a user does not exist (prevents user enumeration by timing). */
  private dummyHash: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return hash(password, { type: argon2id });
  }

  verify(passwordHash: string, password: string): Promise<boolean> {
    return verify(passwordHash, password);
  }

  async verifyDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('timing-equalizer-not-a-real-password');
    await verify(await this.dummyHash, password);
    return false;
  }
}
