import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePillarGenerationCompleteness } from '../lib/opc-generation-validator.js';
import {
  syncParsedPromptsFromPlan,
  runOpcGenerationValidationGate
} from '../lib/opc-generation-repair.js';

function makeClipPlan(count = 6, overrides = {}) {
  return Array.from({ length: count }, (_, idx) => {
    const c = idx + 1;
    return {
      clip_index: c,
      visual_action: `Visual action description for clip ${c}`,
      new_vo: `Ini adalah naskah voiceover untuk klip ${c}.`,
      t2i_prompt: `(VERTICAL 9:16) Shot on 50mm lens for clip ${c} warm morning lighting`,
      i2v_prompt: `(VERTICAL 9:16) Smooth gentle camera push-in on clip ${c}`,
      t2v_prompt: '',
      ...(overrides[c] || {})
    };
  });
}

function makeParsedFromPlan(plan, { caption = 'Caption lengkap edukasi dapur.', tiktok = 'Yuk simak tips dapur hari ini! #DapurBotani', extra = {} } = {}) {
  return {
    storyboard: plan.map(p => ({ scene: p.clip_index, visual_description: p.visual_action })),
    voiceover: plan.map(p => ({ scene: p.clip_index, narration: p.new_vo })),
    t2i_prompts: plan.map(p => ({ clip: p.clip_index, prompt: p.t2i_prompt })),
    i2v_prompts: plan.map(p => ({ clip: p.clip_index, prompt: p.i2v_prompt })),
    t2v_prompts: plan.map(p => ({ clip: p.clip_index, prompt: p.t2v_prompt })),
    caption,
    tiktok_caption: tiktok,
    social_media_package: {
      title: 'Judul Video Edukasi',
      caption,
      caption_tiktok: tiktok
    },
    ...extra
  };
}

test('validatePillarGenerationCompleteness enforces hybrid_lock i2v/t2i, pure_t2v, VO/no_vo, and captions', () => {
  const baseCampaign = {
    visual_mode: 'hybrid_lock',
    audio_engine_mode: 'minimax_tts',
    enable_tts: 1,
    target_clips_count: 6,
    auto_sync_contentflow: 1,
    post_tiktok_draft: 1
  };

  // 1. Complete 6-clip hybrid_lock passes (even with safe words like probiotik/biologis)
  const fullPlan = makeClipPlan(6);
  const fullParsed = makeParsedFromPlan(fullPlan, {
    tiktok: 'Manfaat probiotik dan proses biologis alami di rumah! #DapurBotani'
  });
  const okRes = validatePillarGenerationCompleteness({
    parsed: fullParsed,
    newVideoPlan: fullPlan,
    campaign: baseCampaign,
    targetClips: 6
  });
  assert.equal(okRes.ok, true);

  // 2. Reject missing i2v_prompt on clip 2 or t2i_prompt on clip 4
  const missingI2vPlan = makeClipPlan(6, { 2: { i2v_prompt: '' }, 4: { t2i_prompt: '' } });
  const missingI2vParsed = makeParsedFromPlan(missingI2vPlan);
  const failHybrid = validatePillarGenerationCompleteness({
    parsed: missingI2vParsed,
    newVideoPlan: missingI2vPlan,
    campaign: baseCampaign,
    targetClips: 6
  });
  assert.equal(failHybrid.ok, false);
  assert.equal(failHybrid.structuralFailure, false);
  assert.deepEqual(failHybrid.affectedClips, [2, 4]);
  assert.ok(failHybrid.summary.includes('i2v_prompt(clip:2)'));
  assert.ok(failHybrid.summary.includes('t2i_prompt(clip:4)'));

  // 3. Reject when parsed.i2v_prompts is out of sync with newVideoPlan
  const unsyncedParsed = makeParsedFromPlan(fullPlan);
  unsyncedParsed.i2v_prompts = unsyncedParsed.i2v_prompts.filter(p => p.clip !== 2);
  const unsyncedRes = validatePillarGenerationCompleteness({
    parsed: unsyncedParsed,
    newVideoPlan: fullPlan,
    campaign: baseCampaign,
    targetClips: 6
  });
  assert.equal(unsyncedRes.ok, false);
  assert.ok(unsyncedRes.summary.includes('i2v_prompt(clip:2)'));

  // 4. pure_t2v passes with empty t2i/i2v prompts when t2v_prompt is complete, rejects missing clip 1 t2v_prompt
  const t2vPlan = Array.from({ length: 4 }, (_, idx) => ({
    clip_index: idx + 1,
    visual_action: `Scene ${idx + 1}`,
    new_vo: `Narasi klip ${idx + 1}`,
    t2i_prompt: '',
    i2v_prompt: '',
    t2v_prompt: `(VERTICAL 9:16) Full standalone T2V cinematic scene for clip ${idx + 1}`
  }));
  const t2vParsed = makeParsedFromPlan(t2vPlan);
  assert.equal(
    validatePillarGenerationCompleteness({
      parsed: t2vParsed,
      newVideoPlan: t2vPlan,
      campaign: { ...baseCampaign, visual_mode: 'pure_t2v', target_clips_count: 4 },
      targetClips: 4
    }).ok,
    true
  );

  t2vPlan[0].t2v_prompt = '';
  t2vParsed.t2v_prompts[0].prompt = '';
  const failT2v = validatePillarGenerationCompleteness({
    parsed: t2vParsed,
    newVideoPlan: t2vPlan,
    campaign: { ...baseCampaign, visual_mode: 'pure_t2v', target_clips_count: 4 },
    targetClips: 4
  });
  assert.equal(failT2v.ok, false);
  assert.ok(failT2v.summary.includes('t2v_prompt(clip:1)'));

  // 5. Empty VO rejected when TTS active, allowed when audio_engine_mode === 'no_vo'
  const noVoPlan = makeClipPlan(4, { 3: { new_vo: '' } });
  const noVoParsed = makeParsedFromPlan(noVoPlan);
  assert.equal(
    validatePillarGenerationCompleteness({
      parsed: noVoParsed,
      newVideoPlan: noVoPlan,
      campaign: { ...baseCampaign, target_clips_count: 4 },
      targetClips: 4
    }).ok,
    false
  );
  assert.equal(
    validatePillarGenerationCompleteness({
      parsed: noVoParsed,
      newVideoPlan: noVoPlan,
      campaign: { ...baseCampaign, audio_engine_mode: 'no_vo', target_clips_count: 4 },
      targetClips: 4
    }).ok,
    true
  );

  // 6. Empty caption or disallowed bio CTA in organic mode rejected
  const emptyCapParsed = makeParsedFromPlan(makeClipPlan(4), { caption: '', tiktok: '' });
  emptyCapParsed.yt_desc = '';
  const failCap = validatePillarGenerationCompleteness({
    parsed: emptyCapParsed,
    newVideoPlan: makeClipPlan(4),
    campaign: { ...baseCampaign, target_clips_count: 4 },
    targetClips: 4
  });
  assert.equal(failCap.ok, false);
  assert.ok(failCap.summary.includes('caption'));

  // 7. Strategy 6 fallback empty storyboard triggers structuralFailure
  const strategy6Res = validatePillarGenerationCompleteness({
    parsed: { storyboard: [], voiceover: [], t2v_prompts: [], tiktok_caption: '', ig_caption: '' },
    newVideoPlan: [],
    campaign: baseCampaign,
    targetClips: 6
  });
  assert.equal(strategy6Res.ok, false);
  assert.equal(strategy6Res.structuralFailure, true);
});

test('runOpcGenerationValidationGate repairs missing clip 2 i2v_prompt without touching other clips or VO', async () => {
  const brokenPlan = makeClipPlan(6, { 2: { i2v_prompt: '' } });
  const brokenParsed = makeParsedFromPlan(brokenPlan);
  syncParsedPromptsFromPlan(brokenParsed, brokenPlan, 'hybrid_lock');
  const originalClip1Vo = brokenPlan[0].new_vo;
  const originalClip2Vo = brokenPlan[1].new_vo;

  let fullRetries = 0;
  let repairCalls = 0;

  const outcome = await runOpcGenerationValidationGate({
    initialState: {
      parsed: brokenParsed,
      newVideoPlan: brokenPlan,
      voiceover: brokenParsed.voiceover,
      videoDna: {}
    },
    campaign: {
      visual_mode: 'hybrid_lock',
      audio_engine_mode: 'minimax_tts',
      enable_tts: 1,
      target_clips_count: 6,
      auto_sync_contentflow: 1,
      post_tiktok_draft: 1
    },
    targetClips: 6,
    runRepairGeminiFn: async () => {
      repairCalls += 1;
      return {
        repairs: [
          { clip: 2, i2v_prompt: '(VERTICAL 9:16) Gentle slow zoom-in on clip 2 subject preparing ingredients' }
        ]
      };
    },
    fullGenerateFn: async () => {
      fullRetries += 1;
      return null;
    }
  });

  assert.equal(outcome.ok, true);
  assert.equal(repairCalls, 1);
  assert.equal(fullRetries, 0);
  assert.deepEqual(outcome.meta.repaired_clips, [2]);
  assert.deepEqual(outcome.meta.repaired_fields, ['i2v_prompt']);
  assert.ok(outcome.state.newVideoPlan[1].i2v_prompt.includes('Gentle slow zoom-in'));
  assert.equal(outcome.state.parsed.i2v_prompts.find(p => p.clip === 2)?.prompt, outcome.state.newVideoPlan[1].i2v_prompt);
  assert.equal(outcome.state.newVideoPlan[0].new_vo, originalClip1Vo);
  assert.equal(outcome.state.newVideoPlan[1].new_vo, originalClip2Vo);
});

test('runOpcGenerationValidationGate triggers 1x full retry and fails fast when generation remains incomplete', async () => {
  const brokenPlan = makeClipPlan(6, { 2: { i2v_prompt: '' } });
  const brokenParsed = makeParsedFromPlan(brokenPlan);
  let fullRetries = 0;
  let downstreamImageOrTtsCalled = false;

  const outcome = await runOpcGenerationValidationGate({
    initialState: {
      parsed: brokenParsed,
      newVideoPlan: brokenPlan,
      voiceover: brokenParsed.voiceover,
      videoDna: {}
    },
    campaign: {
      visual_mode: 'hybrid_lock',
      audio_engine_mode: 'minimax_tts',
      enable_tts: 1,
      target_clips_count: 6
    },
    targetClips: 6,
    runRepairGeminiFn: async () => ({ repairs: [] }),
    fullGenerateFn: async () => {
      fullRetries += 1;
      const stillBrokenPlan = makeClipPlan(6, { 2: { i2v_prompt: '' } });
      return {
        parsed: makeParsedFromPlan(stillBrokenPlan),
        newVideoPlan: stillBrokenPlan,
        voiceover: stillBrokenPlan.map(p => ({ scene: p.clip_index, narration: p.new_vo })),
        videoDna: {}
      };
    }
  });

  if (outcome.ok) {
    downstreamImageOrTtsCalled = true;
  }

  assert.equal(outcome.ok, false);
  assert.equal(fullRetries, 1);
  assert.equal(outcome.meta.full_retried, true);
  assert.equal(outcome.meta.passed, false);
  assert.ok(outcome.validation.summary.includes('i2v_prompt(clip:2)'));
  assert.equal(downstreamImageOrTtsCalled, false);
});

test('validatePillarGenerationCompleteness accepts empty VO for recipe_campaign in no_vo mode', () => {
  const plan = makeClipPlan(8).map((clip) => ({ ...clip, new_vo: '' }));
  const parsed = {
    ...makeParsedFromPlan(plan),
    voiceover: plan.map((p) => ({
      scene: p.clip_index,
      narration: '',
      ambient_sfx_cue: 'Crisp chocolate shell crack'
    }))
  };

  const result = validatePillarGenerationCompleteness({
    parsed,
    newVideoPlan: plan,
    campaign: {
      content_pillar: 'Recipe Campaign',
      visual_mode: 'hybrid_lock',
      audio_engine_mode: 'no_vo',
      enable_tts: 0,
      target_clips_count: 8,
      auto_sync_contentflow: 1
    },
    targetClips: 8
  });

  assert.equal(result.ok, true);
  assert.equal(result.missing.length, 0);
});
