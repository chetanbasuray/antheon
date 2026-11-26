import { expect, it } from 'vitest';
import { UNLOCKS } from '../src/types';

it('has six unlocks', () => { expect(UNLOCKS).toHaveLength(6); });
