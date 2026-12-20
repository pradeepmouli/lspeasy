import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { serializeMessage } from '../../src/jsonrpc/framing.js';
import { MessageReader } from '../../src/jsonrpc/reader.js';

const reply = { jsonrpc: '2.0', id: 7, result: 'ok' } as const;
const frame = serializeMessage(reply);
const badBody = Buffer.from('Content-Length: 1\r\n\r\n{');

describe('MessageReader after invalid JSON', () => {
  it.each([0, 4, frame.length - 1, frame.length])(
    'preserves the next reply with %i of its bytes in the same chunk',
    (split) => {
      const input = new PassThrough();
      const reader = new MessageReader(input);
      const events: unknown[] = [];
      reader.on('error', (error: Error) => events.push(error));
      reader.on('message', (message) => events.push(message));

      input.write(Buffer.concat([badBody, frame.subarray(0, split)]));
      input.end(frame.subarray(split));

      expect(events).toEqual([
        expect.objectContaining({
          message: expect.stringContaining('Failed to parse JSON-RPC message')
        }),
        reply
      ]);
    }
  );

  it.each(['invalid', '1x'])('discards buffered data for a malformed length %s', (length) => {
    const input = new PassThrough();
    const reader = new MessageReader(input);
    const onMessage = vi.fn();
    const onError = vi.fn();
    reader.on('message', onMessage);
    reader.on('error', onError);

    input.write(Buffer.concat([Buffer.from(`Content-Length: ${length}\r\n\r\n{`), frame]));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onMessage).not.toHaveBeenCalled();
    input.end(frame);
    expect(onMessage).toHaveBeenCalledExactlyOnceWith(reply);
  });
});
