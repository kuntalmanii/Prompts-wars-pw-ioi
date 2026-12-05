import { afterEach, describe, expect, it } from 'vitest';
import {
  SessionTokenError,
  signState,
  verifyState,
} from '@/server/sessionToken';
import { createInitialRunState } from '@/server/stateMachine';

describe('HMAC sessionToken signing and verification', () => {
  const originalSecret = process.env.SESSION_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = originalSecret;
    }
  });

  it('signs and verifies a valid RunState round-trip', () => {
    process.env.SESSION_SECRET = 'test-secret-32-chars-minimum-1234';
    const state = createInitialRunState();
    const token = signState(state);

    expect(token.split('.')).toHaveLength(2);
    const verified = verifyState(token);
    expect(verified).toEqual(state);
  });

  it('rejects tampering with turnCount, hintCount, or clarificationUsed', () => {
    process.env.SESSION_SECRET = 'test-secret-32-chars-minimum-1234';
    const state = {
      ...createInitialRunState(),
      turnCount: 2,
      hintCount: 1,
      clarificationUsed: true,
    };
    const token = signState(state);
    const [payloadB64, signature] = token.split('.');

    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    );
    decoded.state.turnCount = 0;
    decoded.state.hintCount = 0;
    decoded.state.clarificationUsed = false;

    const tamperedPayload = Buffer.from(JSON.stringify(decoded), 'utf8').toString(
      'base64url',
    );
    const tamperedToken = `${tamperedPayload}.${signature}`;

    expect(() => verifyState(tamperedToken)).toThrow(SessionTokenError);
  });

  it('rejects malformed tokens, wrong signatures, and secret mismatches', () => {
    process.env.SESSION_SECRET = 'secret-a';
    const token = signState(createInitialRunState());

    expect(() => verifyState('')).toThrow(SessionTokenError);
    expect(() => verifyState('not-a-valid-token')).toThrow(SessionTokenError);
    expect(() => verifyState(`${token}tamper`)).toThrow(SessionTokenError);

    process.env.SESSION_SECRET = 'secret-b';
    expect(() => verifyState(token)).toThrow(SessionTokenError);
  });
});
