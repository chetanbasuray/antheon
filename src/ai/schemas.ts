import { PRIEST_ACTIONS, PRIEST_TARGETS, UNLOCKS, VERDICTS } from '../types';

/** Plain JSON Schema: used as `responseJsonSchema` (cloud) and `responseConstraint` (on-device). */
export const PRIEST_SCHEMA = {
  type: 'object',
  properties: {
    speech: { type: 'string', maxLength: 140 },
    action: { type: 'string', enum: PRIEST_ACTIONS },
    target: { type: 'string', enum: PRIEST_TARGETS },
    moodDelta: { type: 'integer', minimum: -2, maximum: 2 },
  },
  required: ['speech', 'action', 'moodDelta'],
};

export const ERA_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    chronicle: { type: 'string' },
    ageName: { type: 'string' },
    unlock: { type: 'string', enum: UNLOCKS },
    prophecy: { type: 'string' },
    verdict: { type: 'string', enum: VERDICTS },
  },
  required: ['title', 'chronicle', 'ageName', 'unlock', 'prophecy'],
};

export const GOSPEL_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    gospel: { type: 'string' },
    commandment: { type: 'string' },
  },
  required: ['title', 'gospel', 'commandment'],
};
