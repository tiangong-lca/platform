import { serializeDraftSnapshot } from '@/services/workspace/draftSnapshot';

describe('draft snapshot canonicalization', () => {
  it.each([undefined, null, '', '   ', 'undefined', [], {}, [null, undefined, '']])(
    'drops empty payloads: %p',
    (value) => expect(serializeDraftSnapshot(value)).toBe('{}'),
  );

  it('preserves meaningful primitive and non-plain values', () => {
    expect(serializeDraftSnapshot([0, false, ' value ', new Date('2026-01-01Z')])).toBe(
      '[0,false," value ","2026-01-01T00:00:00.000Z"]',
    );
  });

  it('rejects malformed languages and empty texts while retaining non-string text', () => {
    expect(
      JSON.parse(
        serializeDraftSnapshot([
          { '@xml:lang': 1, '#text': 'invalid language' },
          { '@xml:lang': ' ', '#text': 'blank language' },
          { '@xml:lang': 'en', '#text': null },
          { '@xml:lang': 'en', '#text': 'undefined' },
          { '@xml:lang': 'en', '#text': 0 },
          { '@xml:lang': 'de', '#text': false },
          { unrelated: true },
        ]),
      ),
    ).toEqual([
      { '#text': 0, '@xml:lang': 'en' },
      { '#text': false, '@xml:lang': 'de' },
    ]);
  });

  it.each([
    [100, '100'],
    ['200 kg', '200'],
    [[null, { '@xml:lang': 0 }, { '@xml:lang': 'en', '#text': '' }, 0], '0'],
    [[{ '@xml:lang': 'zh', '#text': 'bad' }, '300 kg'], '300'],
    [[{ '@xml:lang': 'zh', '#text': 400 }], '400'],
    [[{ '@xml:lang': ' EN ', '#text': '500 kg' }, 600], '500'],
    [null, undefined],
    [{ '#text': null }, undefined],
    [{ '#text': 'invalid' }, undefined],
  ])('normalizes annual supply %p to %p', (value, expected) => {
    expect(JSON.parse(serializeDraftSnapshot({ annualSupplyOrProductionVolume: value }))).toEqual(
      expected === undefined ? {} : { annualSupplyOrProductionVolume: expected },
    );
  });
});
