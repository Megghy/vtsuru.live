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

const highlightTones = [
  'linear-gradient(180deg, transparent 48%, rgba(235, 198, 134, 0.36) 48%, rgba(235, 198, 134, 0.28) 92%, transparent 92%)',
  'linear-gradient(180deg, transparent 48%, rgba(226, 178, 166, 0.32) 48%, rgba(226, 178, 166, 0.24) 92%, transparent 92%)',
  'linear-gradient(180deg, transparent 48%, rgba(196, 211, 185, 0.36) 48%, rgba(196, 211, 185, 0.26) 92%, transparent 92%)',
  'linear-gradient(180deg, transparent 48%, rgba(188, 206, 224, 0.34) 48%, rgba(188, 206, 224, 0.24) 92%, transparent 92%)',
]

function formatRank(idx: number) {
  return String(idx + 1).padStart(2, '0')
}
</script>

<template>
  <article class="washi-stage">
    <div class="washi-sheet">
      <!-- 顶部线性提袋/信封徽记 -->
      <header class="washi-header">
        <div
          class="washi-emblem"
          aria-hidden="true"
        >
          <svg
            width="28"
            height="32"
            viewBox="0 0 28 32"
            fill="none"
          >
            <path
              d="M9.5 10.5V7.8C9.5 5.3 11.5 3.3 14 3.3C16.5 3.3 18.5 5.3 18.5 7.8V10.5"
              stroke="#9C8E7D"
              stroke-width="1.25"
              stroke-linecap="round"
            />
            <rect
              x="4.5"
              y="10.5"
              width="19"
              height="17.5"
              rx="2.2"
              stroke="#9C8E7D"
              stroke-width="1.25"
              fill="#FAF7F0"
            />
            <path
              d="M8.5 16.5H19.5M10.5 21H17.5"
              stroke="#C5B9A7"
              stroke-width="1.1"
              stroke-linecap="round"
            />
          </svg>
        </div>

        <p class="washi-kicker">
          <span>{{ model.settings.subtitle }}</span>
          <span class="washi-kicker__sep">·</span>
          <span class="washi-kicker__en">WITH THANKS</span>
        </p>

        <h1 class="washi-title">{{ model.settings.title }}</h1>

        <p class="washi-period">{{ model.periodFull }}</p>

        <div
          v-if="model.settings.showStreamerBadge && model.streamerName"
          class="washi-streamer"
        >
          <ThankYouAvatar
            v-if="model.streamerAvatar"
            :u-face="model.streamerAvatar"
            :name="model.streamerName"
            :size="18"
            border-color="rgba(140, 126, 112, 0.25)"
          />
          <span>{{ model.streamerName }}</span>
          <span
            v-if="model.summary.mode === 'live' && model.summary.liveTitle"
            class="washi-streamer__live"
          >
            / {{ model.summary.liveTitle }}
          </span>
        </div>
      </header>

      <!-- 三栏摘要刻度带 -->
      <section class="washi-metrics">
        <div class="washi-metric">
          <span class="washi-metric__label">周期</span>
          <strong class="washi-metric__value">{{ model.periodShort }}</strong>
        </div>
        <div class="washi-metric washi-metric--bordered">
          <span class="washi-metric__label">致谢</span>
          <strong class="washi-metric__value">{{ model.audienceLabel }}</strong>
        </div>
        <div class="washi-metric">
          <span class="washi-metric__label">心意</span>
          <strong class="washi-metric__value">{{ model.totalShownItems }} 份</strong>
        </div>
      </section>

      <!-- 列表分隔标题 -->
      <div class="washi-divider">
        <span class="washi-divider__line" />
        <span class="washi-divider__text">心意明细 · {{ model.audienceLabel }}</span>
        <span class="washi-divider__line" />
      </div>

      <!-- 观众心意明细 -->
      <ol class="washi-list">
        <li
          v-for="(user, idx) in model.users"
          :key="user.ouId"
          class="washi-row"
        >
          <span
            v-if="model.settings.showRankNumber"
            class="washi-row__rank"
          >
            {{ formatRank(idx) }}
          </span>

          <ThankYouAvatar
            v-if="model.settings.showAvatar"
            :u-face="user.uFace"
            :uid="user.uid"
            :name="user.uName"
            :size="30"
            border-color="rgba(130, 114, 96, 0.22)"
            fallback-bg="#EDE6D8"
            fallback-color="#5E5144"
          />

          <div class="washi-row__body">
            <div class="washi-row__head">
              <span
                class="washi-row__name"
                :style="{ backgroundImage: highlightTones[idx % highlightTones.length] }"
              >
                {{ user.uName }}
              </span>
              <span class="washi-row__dots" />
              <span class="washi-row__total">{{ user.totalCount }} 份</span>
            </div>

            <div class="washi-row__gifts">
              <span
                v-for="item in user.items"
                :key="`${item.kind}:${item.name}`"
                class="washi-gift"
              >
                <ThankYouItemIcon
                  :item="item"
                  :size="15"
                  tone="light"
                />
                <span class="washi-gift__name">{{ item.name }}</span>
                <span class="washi-gift__count">×{{ item.count }}</span>
              </span>
            </div>
          </div>
        </li>
      </ol>

      <!-- 总计大数字 -->
      <section class="washi-total-block">
        <span class="washi-total-block__prefix">共</span>
        <strong class="washi-total-block__num">{{ model.totalShownItems }}</strong>
        <span class="washi-total-block__suffix">份心意</span>
      </section>

      <!-- 结语与朱砂印章 -->
      <footer class="washi-footer">
        <div class="washi-closing-row">
          <p class="washi-closing">{{ model.settings.closing }}</p>
          <div
            v-if="stampLines.length > 0"
            class="washi-stamp"
          >
            <div class="washi-stamp__inner">
              <span
                v-for="(line, i) in stampLines"
                :key="i"
              >
                {{ line }}
              </span>
            </div>
          </div>
        </div>

        <div
          v-if="model.settings.showFooterSerial"
          class="washi-colophon"
        >
          <span>{{ model.generatedDateText }}</span>
          <span class="washi-colophon__dot">·</span>
          <span class="washi-colophon__serial">{{ model.serialNumber }}</span>
        </div>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.washi-stage {
  width: 540px;
  padding: 26px 24px 30px;
  background-color: #e9e3d7;
  background-image:
    radial-gradient(rgba(122, 106, 86, 0.08) 1px, transparent 0),
    radial-gradient(rgba(160, 144, 120, 0.06) 1px, transparent 0);
  background-size: 22px 22px, 13px 13px;
  background-position: 0 0, 6px 8px;
  color: #2d2620;
  font-family: 'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', Georgia, serif;
  box-sizing: border-box;
}

.washi-sheet {
  background-color: #f8f5ee;
  background-image:
    linear-gradient(180deg, rgba(255, 255, 255, 0.45) 0%, rgba(246, 241, 231, 0.2) 100%),
    repeating-linear-gradient(
      0deg,
      rgba(148, 134, 114, 0.025) 0px,
      rgba(148, 134, 114, 0.025) 1px,
      transparent 1px,
      transparent 5px
    );
  border: 1px solid rgba(162, 148, 128, 0.28);
  box-shadow:
    0 12px 32px -18px rgba(45, 38, 32, 0.26),
    0 1px 0 rgba(255, 255, 255, 0.85) inset;
  padding: 36px 32px 28px;
}

.washi-header {
  text-align: center;
  padding-bottom: 22px;
}

.washi-emblem {
  display: flex;
  justify-content: center;
  margin-bottom: 10px;
}

.washi-kicker {
  margin: 0 0 8px;
  font-size: 11px;
  letter-spacing: 0.2em;
  color: #96897a;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.washi-kicker__en {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.24em;
}

.washi-title {
  margin: 0;
  font-size: 31px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #2c241d;
  line-height: 1.3;
}

.washi-period {
  margin: 10px 0 0;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: #8c7e70;
}

.washi-streamer {
  margin-top: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(156, 142, 125, 0.09);
  font-size: 11px;
  color: #6b5e51;
  max-width: 100%;
}

.washi-streamer__live {
  color: #938575;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 240px;
}

.washi-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid rgba(150, 136, 118, 0.34);
  border-bottom: 1px solid rgba(150, 136, 118, 0.34);
  padding: 13px 0;
}

.washi-metric {
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.washi-metric--bordered {
  border-left: 1px solid rgba(150, 136, 118, 0.22);
  border-right: 1px solid rgba(150, 136, 118, 0.22);
}

.washi-metric__label {
  font-size: 11px;
  letter-spacing: 0.14em;
  color: #9a8d7e;
}

.washi-metric__value {
  font-size: 15px;
  font-weight: 600;
  color: #362d25;
  font-variant-numeric: tabular-nums;
}

.washi-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 22px 0 18px;
}

.washi-divider__line {
  flex: 1;
  height: 1px;
  background: rgba(150, 136, 118, 0.24);
}

.washi-divider__text {
  font-size: 11px;
  letter-spacing: 0.22em;
  color: #9a8d7e;
}

.washi-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.washi-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.washi-row__rank {
  width: 20px;
  padding-top: 6px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  color: #aa9e90;
  flex-shrink: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.washi-row__body {
  flex: 1;
  min-width: 0;
}

.washi-row__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 6px;
}

.washi-row__name {
  font-size: 14.5px;
  font-weight: 600;
  color: #2b231d;
  padding: 0 4px 1px 2px;
  line-height: 1.45;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.washi-row__dots {
  flex: 1;
  border-bottom: 1px dotted rgba(162, 148, 128, 0.42);
  transform: translateY(-3px);
  min-width: 14px;
}

.washi-row__total {
  font-size: 12.5px;
  font-weight: 500;
  color: #6b5e50;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.washi-row__gifts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding-left: 2px;
}

.washi-gift {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  line-height: 1.4;
  color: #6f6255;
}

.washi-gift__name {
  color: #5b4f43;
}

.washi-gift__count {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  color: #9a8b7a;
  font-variant-numeric: tabular-nums;
}

.washi-total-block {
  margin-top: 28px;
  padding: 22px 0 20px;
  border-top: 1px dashed rgba(150, 136, 118, 0.34);
  border-bottom: 1px solid rgba(150, 136, 118, 0.24);
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
}

.washi-total-block__prefix,
.washi-total-block__suffix {
  font-size: 13px;
  letter-spacing: 0.12em;
  color: #8f8273;
}

.washi-total-block__num {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 32px;
  font-weight: 600;
  color: #2b231d;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.washi-footer {
  padding-top: 22px;
}

.washi-closing-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.washi-closing {
  margin: 0;
  font-size: 13px;
  line-height: 1.8;
  color: #6e6153;
  letter-spacing: 0.04em;
  flex: 1;
}

.washi-stamp {
  width: 64px;
  height: 64px;
  border-radius: 9999px;
  border: 1.5px solid rgba(184, 75, 57, 0.65);
  padding: 3px;
  flex-shrink: 0;
  transform: rotate(-10deg);
  display: flex;
  align-items: center;
  justify-content: center;
}

.washi-stamp__inner {
  width: 100%;
  height: 100%;
  border-radius: 9999px;
  border: 1px dashed rgba(184, 75, 57, 0.45);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: rgba(184, 75, 57, 0.84);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.28;
  letter-spacing: 0.1em;
}

.washi-colophon {
  margin-top: 18px;
  text-align: center;
  font-size: 10.5px;
  color: #a6998a;
  letter-spacing: 0.06em;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.washi-colophon__serial {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
}
</style>
