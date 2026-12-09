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
</script>

<template>
  <article class="riso-stage">
    <div class="riso-paper">
      <!-- 非对称瑞士印刷报头 + 套色色标 -->
      <header class="riso-header">
        <div class="riso-header__left">
          <div class="riso-issue-bar">
            <span class="riso-badge">{{ model.settings.subtitle }}</span>
            <span class="riso-period-pill">{{ model.periodShort }}</span>
          </div>
          <h1 class="riso-title">
            <span class="riso-title__shadow" aria-hidden="true">{{ model.settings.title }}</span>
            <span class="riso-title__main">{{ model.settings.title }}</span>
          </h1>
          <p class="riso-subline">
            <span>{{ model.periodFull }}</span>
            <span
              v-if="model.settings.showStreamerBadge && model.streamerName"
              class="riso-subline__host"
            >
              / {{ model.streamerName }}
            </span>
          </p>
        </div>

        <div
          class="riso-register"
          aria-hidden="true"
        >
          <div class="riso-dots">
            <span class="riso-dot riso-dot--blue" />
            <span class="riso-dot riso-dot--coral" />
            <span class="riso-dot riso-dot--overprint" />
          </div>
          <span class="riso-register__code">RISO-2C</span>
        </div>
      </header>

      <!-- 三格粗框统计条 -->
      <section class="riso-grid">
        <div class="riso-grid__cell">
          <span class="riso-grid__label">期次范围</span>
          <strong class="riso-grid__val">{{ model.periodShort }}</strong>
        </div>
        <div class="riso-grid__cell">
          <span class="riso-grid__label">致谢席位</span>
          <strong class="riso-grid__val">{{ model.audienceLabel }}</strong>
        </div>
        <div class="riso-grid__cell riso-grid__cell--accent">
          <span class="riso-grid__label">心意总计</span>
          <strong class="riso-grid__val">{{ model.totalShownItems }} 份</strong>
        </div>
      </section>

      <!-- 清单正文 -->
      <ol class="riso-list">
        <li
          v-for="(user, idx) in model.users"
          :key="user.ouId"
          class="riso-item"
        >
          <div class="riso-item__left">
            <span
              v-if="model.settings.showRankNumber"
              class="riso-rank"
              :class="{ 'riso-rank--top': idx < 3 }"
            >
              {{ String(idx + 1).padStart(2, '0') }}
            </span>
            <ThankYouAvatar
              v-if="model.settings.showAvatar"
              :u-face="user.uFace"
              :uid="user.uid"
              :name="user.uName"
              :size="30"
              radius="4px"
              border-color="#1C449C"
              fallback-bg="#E2E8F5"
              fallback-color="#1C449C"
            />
          </div>

          <div class="riso-item__body">
            <div class="riso-item__head">
              <strong class="riso-item__name">{{ user.uName }}</strong>
              <span class="riso-item__count">{{ user.totalCount }} 份</span>
            </div>

            <div class="riso-item__gifts">
              <span
                v-for="item in user.items"
                :key="`${item.kind}:${item.name}`"
                class="riso-tag"
              >
                <ThankYouItemIcon
                  :item="item"
                  :size="14"
                  tone="light"
                />
                <span>{{ item.name }}</span>
                <span class="riso-tag__num">×{{ item.count }}</span>
              </span>
            </div>
          </div>
        </li>
      </ol>

      <!-- 票根撕裂线 + 珊瑚红汇总条 -->
      <footer class="riso-footer">
        <div class="riso-stub-line" />

        <div class="riso-total-banner">
          <div class="riso-total-banner__left">
            <span class="riso-total-banner__kicker">TOTAL RECEIPT</span>
            <p class="riso-closing">{{ model.settings.closing }}</p>
          </div>

          <div class="riso-total-banner__right">
            <strong class="riso-total-num">{{ model.totalShownItems }}</strong>
            <span class="riso-total-unit">份心意</span>
          </div>
        </div>

        <div class="riso-bottom-bar">
          <div
            v-if="model.settings.showFooterSerial"
            class="riso-colophon"
          >
            <span>{{ model.generatedDateText }}</span>
            <span>{{ model.serialNumber }}</span>
          </div>
          <div
            v-if="stampLines.length > 0"
            class="riso-stamp"
          >
            <span
              v-for="(line, i) in stampLines"
              :key="i"
            >
              {{ line }}
            </span>
          </div>
        </div>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.riso-stage {
  width: 540px;
  padding: 20px;
  background-color: #ebe4d4;
  background-image:
    radial-gradient(rgba(28, 68, 156, 0.14) 1px, transparent 0),
    radial-gradient(rgba(232, 84, 62, 0.08) 1px, transparent 0);
  background-size: 16px 16px, 24px 24px;
  background-position: 0 0, 8px 8px;
  color: #1c449c;
  font-family: 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  box-sizing: border-box;
}

.riso-paper {
  background-color: #f6f1e4;
  border: 2px solid #1c449c;
  box-shadow: 5px 5px 0 rgba(232, 84, 62, 0.85);
  padding: 26px 24px 22px;
}

.riso-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding-bottom: 18px;
  border-bottom: 2px solid #1c449c;
}

.riso-header__left {
  flex: 1;
  min-width: 0;
}

.riso-issue-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.riso-badge {
  display: inline-block;
  background: #e8543e;
  color: #fff8f0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  padding: 2px 8px;
}

.riso-period-pill {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #1c449c;
  border: 1.5px solid #1c449c;
  padding: 1px 7px;
}

.riso-title {
  position: relative;
  margin: 0;
  font-size: 36px;
  font-weight: 900;
  line-height: 1.12;
  letter-spacing: 0.06em;
}

.riso-title__shadow {
  position: absolute;
  left: 2.5px;
  top: 2px;
  color: rgba(232, 84, 62, 0.42);
  pointer-events: none;
  user-select: none;
}

.riso-title__main {
  position: relative;
  color: #1c449c;
}

.riso-subline {
  margin: 10px 0 0;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  color: #3f5ea3;
}

.riso-subline__host {
  color: #c84431;
  font-weight: 700;
}

.riso-register {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding-top: 4px;
  flex-shrink: 0;
}

.riso-dots {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.riso-dot {
  width: 11px;
  height: 11px;
  border-radius: 9999px;
}

.riso-dot--blue {
  background: #1c449c;
}

.riso-dot--coral {
  background: #e8543e;
}

.riso-dot--overprint {
  background: #4b2b63;
}

.riso-register__code {
  writing-mode: vertical-rl;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #4b2b63;
}

.riso-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-bottom: 2px solid #1c449c;
}

.riso-grid__cell {
  padding: 10px 8px;
  border-right: 1.5px solid #1c449c;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.riso-grid__cell:last-child {
  border-right: none;
}

.riso-grid__cell--accent {
  background: rgba(232, 84, 62, 0.12);
}

.riso-grid__label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #4c6ab0;
}

.riso-grid__val {
  font-size: 15px;
  font-weight: 900;
  color: #1c449c;
  font-variant-numeric: tabular-nums;
}

.riso-grid__cell--accent .riso-grid__val {
  color: #d6422d;
}

.riso-list {
  list-style: none;
  margin: 0;
  padding: 14px 0 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.riso-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px dashed rgba(28, 68, 156, 0.28);
}

.riso-item:last-child {
  border-bottom: none;
  padding-bottom: 4px;
}

.riso-item__left {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.riso-rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 22px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #1c449c;
  border: 1.5px solid #1c449c;
  background: #f6f1e4;
}

.riso-rank--top {
  background: #e8543e;
  border-color: #e8543e;
  color: #fff8f0;
  box-shadow: 2px 2px 0 #1c449c;
}

.riso-item__body {
  flex: 1;
  min-width: 0;
}

.riso-item__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.riso-item__name {
  font-size: 14.5px;
  font-weight: 700;
  color: #173782;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.riso-item__count {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 12px;
  font-weight: 700;
  color: #d6422d;
  flex-shrink: 0;
}

.riso-item__gifts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 7px;
}

.riso-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 500;
  color: #214494;
  background: rgba(28, 68, 156, 0.06);
  border: 1px solid rgba(28, 68, 156, 0.24);
  padding: 2px 6px 2px 4px;
  border-radius: 2px;
}

.riso-tag__num {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10.5px;
  font-weight: 700;
  color: #d6422d;
}

.riso-footer {
  margin-top: 16px;
}

.riso-stub-line {
  height: 2px;
  background-image: repeating-linear-gradient(
    90deg,
    #1c449c 0px,
    #1c449c 7px,
    transparent 7px,
    transparent 12px
  );
  margin-bottom: 14px;
}

.riso-total-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  background: #1c449c;
  color: #f6f1e4;
  box-shadow: 3px 3px 0 #e8543e;
}

.riso-total-banner__left {
  flex: 1;
  min-width: 0;
}

.riso-total-banner__kicker {
  display: block;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 9.5px;
  letter-spacing: 0.2em;
  color: #f6b3a6;
  margin-bottom: 4px;
}

.riso-closing {
  margin: 0;
  font-size: 12px;
  line-height: 1.65;
  color: #f3ede0;
}

.riso-total-banner__right {
  text-align: right;
  flex-shrink: 0;
  padding-left: 12px;
  border-left: 1px dashed rgba(246, 241, 228, 0.35);
}

.riso-total-num {
  display: block;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 32px;
  font-weight: 700;
  line-height: 1;
  color: #ffffff;
}

.riso-total-unit {
  font-size: 11px;
  color: #f6b3a6;
}

.riso-bottom-bar {
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.riso-colophon {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  color: #4f6cb0;
}

.riso-stamp {
  border: 1.8px solid #e8543e;
  color: #e8543e;
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.14em;
  display: inline-flex;
  gap: 4px;
  transform: rotate(-3deg);
}
</style>
