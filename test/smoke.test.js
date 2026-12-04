import { describe, it, expect } from 'vitest';
import { VERSION } from '../src/index.js';
describe('harness', () => {
    it('runs tests', () => {
        expect(VERSION).toBe('0.1.0');
    });
});
//# sourceMappingURL=smoke.test.js.map