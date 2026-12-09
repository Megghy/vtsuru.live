<script setup lang="ts">
import { computed } from 'vue'

import ThankYouAvatar from '../ThankYouAvatar.vue'
import ThankYouItemIcon from '../ThankYouItemIcon.vue'
import type { ThankYouRenderModel } from '../types'

const props = defineProps<{
  model: ThankYouRenderModel
}>()

const stampLines = computed(() =>
  props.model.settings.stampText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 2),
)

function formatStarId(idx: number) {
  return `S-${String(idx + 1).padStart(2, '0')}`
}
</script>

<template>
  <article class="cyano-stage">
    <div class="cyano-frame">
      <!-- 四角天文测绘对准准星 -->
      <span
        class="cyano-corner cyano-corner--tl"
        aria-hidden="true"
      />
      <span
        class="cyano-corner cyano-corner--tr"
        aria-hidden="true"
      />
      <span
        class="cyano-corner cyano-corner--bl"
        aria-hidden="true"
      />
      <span
        class="cyano-corner cyano-corner--br"
        aria-hidden="true"
      />

      <!-- 顶部星盘弧线观测头 -->
      <header class="cyano-header">
        <div
          class="cyano-astrolabe"
          aria-hidden="true"
        >
          <svg
            width="280"
            height="72"
            viewBox="0 0 280 72"
            fill="none"
          >
            <path
              d="M24 68 A116 116 0 0 1 256 68"
              stroke="rgba(232,240,248,0.28)"
              stroke-width="1"
            />
            <path
              d="M54 68 A86 86 0 0 1 226 68"
              stroke="rgba(232,240,248,0.18)"
              stroke-width="1"
              stroke-dasharray="3 4"
            />
            <line
              x1="140"
              y1="8"
              x2="140"
              y2="68"
              stroke="rgba(232,240,248,0.18)"
              stroke-width="1"
            />
            <line
              x1="16"
              y1="68"
              x2="264"
              y2="68"
              stroke="rgba(232,240,248,0.28)"
              stroke-width="1"
            />
            <!-- 北极星四芒 -->
            <path
              d="M140 16L142.2 23.8L150 26L142.2 28.2L140 36L137.8 28.2L130 26L137.8 23.8L140 16Z"
              fill="#E5C98B"
            />
            <circle
              cx="84"
              cy="44"
              r="2"
              fill="#E8F0F8"
              opacity="0.8"
            />
            <circle
              cx="198"
              cy="39"
              r="1.8"
              fill="#E5C98B"
              opacity="0.9"
            />
            <circle
              cx="66"
              cy="56"
              r="1.2"
              fill="#89A8C8"
            />
            <circle
              cx="215"
              cy="54"
              r="1.3"
              fill="#E8F0F8"
              opacity="0.7"
            />
            <path
              d="M84 44L140 26L198 39"
              stroke="rgba(229,201,139,0.34)"
              stroke-width="0.9"
              stroke-dasharray="2 3"
            />
          </svg>
        </div>

        <p class="cyano-kicker">{{ model.settings.subtitle }}</p>
        <h1 class="cyano-title">{{ model.settings.title }}</h1>
        <p class="cyano-period">{{ model.periodFull }}</p>

        <div
          v-if="model.settings.showStreamerBadge && model.streamerName"
          class="cyano-observer"
        >
          <span>观测站 · {{ model.streamerName }}</span>
          <span
            v-if="model.summary.mode === 'live' && model.summary.liveTitle"
            class="cyano-observer__live"
          >
            / {{ model.summary.liveTitle }}
          </span>
        </div>
      </header>

      <!-- 经纬观测参数带 -->
      <section class="cyano-telemetry">
        <div class="cyano-cell">
          <span class="cyano-cell__key">观测时段</span>
          <strong class="cyano-cell__val">{{ model.periodShort }}</strong>
        </div>
        <div class="cyano-cell cyano-cell--mid">
          <span class="cyano-cell__key">收录星标</span>
          <strong class="cyano-cell__val">{{ model.audienceLabel }}</strong>
        </div>
        <div class="cyano-cell">
          <span class="cyano-cell__key">光点总计</span>
          <strong class="cyano-cell__val">{{ model.totalShownItems }} 份</strong>
        </div>
      </section>

      <!-- 星表正文 -->
      <ol class="cyano-catalog">
        <li
          v-for="(user, idx) in model.users"
          :key="user.ouId"
          class="cyano-entry"
        >
          <div class="cyano-entry__rail">
            <span
              v-if="model.settings.showRankNumber"
              class="cyano-entry__code"
              :class="{ 'cyano-entry__code--bright': idx < 3 }"
            >
              {{ formatStarId(idx) }}
            </span>
            <ThankYouAvatar
              v-if="model.settings.showAvatar"
              :u-face="user.uFace"
              :uid="user.uid"
              :name="user.uName"
              :size="30"
              border-color="rgba(229, 201, 139, 0.42)"
              fallback-bg="#1B3D63"
              fallback-color="#E8F0F8"
            />
          </div>

          <div class="cyano-entry__content">
            <div class="cyano-entry__top">
              <span class="cyano-entry__name">{{ user.uName }}</span>
              <span class="cyano-entry__rule" />
              <span class="cyano-entry__count">{{ user.totalCount }} 份</span>
            </div>

            <div class="cyano-entry__gifts">
              <span
                v-for="item in user.items"
                :key="`${item.kind}:${item.name}`"
                class="cyano-chip"
              >
                <ThankYouItemIcon
                  :item="item"
                  :size="14"
                  tone="dark"
                />
                <span>{{ item.name }}</span>
                <span class="cyano-chip__qty">×{{ item.count }}</span>
              </span>
            </div>
          </div>
        </li>
      </ol>

      <!-- 底部星图归档摘要与椭圆验讫印 -->
      <footer class="cyano-footer">
        <div class="cyano-summary-band">
          <span class="cyano-summary-band__label">星表记录总计</span>
          <strong class="cyano-summary-band__num">{{ model.totalShownItems }}</strong>
          <span class="cyano-summary-band__unit">份心意</span>
        </div>

        <div class="cyano-closing-wrap">
          <p class="cyano-closing">{{ model.settings.closing }}</p>
          <div
            v-if="stampLines.length > 0"
            class="cyano-seal"
          >
            <span
              v-for="(line, i) in stampLines"
              :key="i"
            >
              {{ line }}
            </span>
          </div>
        </div>

        <div
          v-if="model.settings.showFooterSerial"
          class="cyano-meta"
        >
          <span>{{ model.generatedDateText }}</span>
          <span>{{ model.serialNumber }}</span>
        </div>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.cyano-stage {
  width: 540px;
  padding: 20px;
  background-color: #0e2238;
  background-image:
    radial-gradient(circle at 18% 12%, rgba(44, 94, 148, 0.42) 0%, transparent 45%),
    radial-gradient(circle at 86% 78%, rgba(28, 74, 122, 0.38) 0%, transparent 48%),
    radial-gradient(rgba(232, 240, 248, 0.08) 1px, transparent 0),
    linear-gradient(rgba(137, 168, 200, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(137, 168, 200, 0.05) 1px, transparent 1px);
  background-size: 100% 100%, 100% 100%, 28px 28px, 36px 36px, 36px 36px;
  color: #e8f0f8;
  font-family: 'Noto Serif SC', 'Source Han Serif SC', Georgia, serif;
  box-sizing: border-box;
}

.cyano-frame {
  position: relative;
  border: 1px solid rgba(208, 226, 244, 0.34);
  outline: 1px solid rgba(208, 226, 244, 0.14);
  outline-offset: -6px;
  padding: 28px 28px 24px;
  background: rgba(14, 34, 56, 0.56);
}

.cyano-corner {
  position: absolute;
  width: 11px;
  height: 11px;
  border-color: #e5c98b;
  border-style: solid;
  pointer-events: none;
}

.cyano-corner--tl {
  top: -1px;
  left: -1px;
  border-width: 2px 0 0 2px;
}

.cyano-corner--tr {
  top: -1px;
  right: -1px;
  border-width: 2px 2px 0 0;
}

.cyano-corner--bl {
  bottom: -1px;
  left: -1px;
  border-width: 0 0 2px 2px;
}

.cyano-corner--br {
  bottom: -1px;
  right: -1px;
  border-width: 0 2px 2px 0;
}

.cyano-header {
  text-align: center;
  padding-bottom: 18px;
}

.cyano-astrolabe {
  display: flex;
  justify-content: center;
  margin-bottom: 6px;
}

.cyano-kicker {
  margin: 0 0 6px;
  font-size: 11px;
  letter-spacing: 0.28em;
  color: #e5c98b;
}

.cyano-title {
  margin: 0;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: #f4f8fc;
}

.cyano-period {
  margin: 8px 0 0;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11.5px;
  color: #93b2d2;
  letter-spacing: 0.08em;
}

.cyano-observer {
  margin-top: 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #b8d0e8;
  border: 1px solid rgba(208, 226, 244, 0.2);
  padding: 2px 10px;
  border-radius: 2px;
  max-width: 100%;
}

.cyano-observer__live {
  color: #88a9cb;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 220px;
}

.cyano-telemetry {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid rgba(208, 226, 244, 0.26);
  border-bottom: 1px solid rgba(208, 226, 244, 0.26);
  margin-bottom: 20px;
}

.cyano-cell {
  padding: 11px 6px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.cyano-cell--mid {
  border-left: 1px solid rgba(208, 226, 244, 0.18);
  border-right: 1px solid rgba(208, 226, 244, 0.18);
}

.cyano-cell__key {
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: #89a8c8;
}

.cyano-cell__val {
  font-size: 14px;
  font-weight: 600;
  color: #f2f7fc;
  font-variant-numeric: tabular-nums;
}

.cyano-catalog {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cyano-entry {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(208, 226, 244, 0.1);
}

.cyano-entry:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.cyano-entry__rail {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.cyano-entry__code {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10.5px;
  color: #7ea0c4;
  width: 30px;
  font-variant-numeric: tabular-nums;
}

.cyano-entry__code--bright {
  color: #e5c98b;
  font-weight: 600;
}

.cyano-entry__content {
  flex: 1;
  min-width: 0;
}

.cyano-entry__top {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 6px;
}

.cyano-entry__name {
  font-size: 14px;
  font-weight: 600;
  color: #f1f7fd;
  max-width: 245px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cyano-entry__rule {
  flex: 1;
  border-bottom: 1px dashed rgba(169, 198, 226, 0.28);
  transform: translateY(-3px);
  min-width: 12px;
}

.cyano-entry__count {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 12px;
  color: #e5c98b;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.cyano-entry__gifts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 8px;
}

.cyano-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: #c9ddf0;
  background: rgba(232, 240, 248, 0.06);
  border: 1px solid rgba(208, 226, 244, 0.14);
  padding: 2px 7px 2px 5px;
  border-radius: 2px;
}

.cyano-chip__qty {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10.5px;
  color: #93b4d4;
}

.cyano-footer {
  margin-top: 22px;
  border-top: 1px solid rgba(208, 226, 244, 0.26);
  padding-top: 18px;
}

.cyano-summary-band {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
  margin-bottom: 18px;
}

.cyano-summary-band__label,
.cyano-summary-band__unit {
  font-size: 12px;
  color: #8fabc9;
  letter-spacing: 0.14em;
}

.cyano-summary-band__num {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 30px;
  font-weight: 600;
  color: #e5c98b;
  line-height: 1;
}

.cyano-closing-wrap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.cyano-closing {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: #c5d9ec;
  flex: 1;
}

.cyano-seal {
  width: 72px;
  height: 46px;
  border-radius: 9999px;
  border: 1.4px solid rgba(229, 201, 139, 0.78);
  outline: 1px solid rgba(229, 201, 139, 0.32);
  outline-offset: -4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #e5c98b;
  font-size: 10.5px;
  letter-spacing: 0.14em;
  line-height: 1.25;
  flex-shrink: 0;
  transform: rotate(-6deg);
}

.cyano-meta {
  margin-top: 16px;
  padding-top: 10px;
  border-top: 1px dashed rgba(208, 226, 244, 0.16);
  display: flex;
  justify-content: space-between;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  color: #7c9dbc;
}
</style>
