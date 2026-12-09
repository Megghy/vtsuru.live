<script setup lang="ts">
import { computed } from 'vue'

import ThankYouAvatar from '../ThankYouAvatar.vue'
import ThankYouItemIcon from '../ThankYouItemIcon.vue'
import type { ThankYouRenderModel } from '../types'

const props = defineProps<{
  model: ThankYouRenderModel
}>()

const stampChars = computed(() => {
  const cleaned = props.model.settings.stampText.replace(/\s+/g, '')
  return Array.from(cleaned).slice(0, 4)
})
</script>

<template>
  <article class="floral-stage">
    <div class="floral-sheet">
      <!-- 左上素雅枝叶线性花笺纹饰 -->
      <svg
        width="104"
        height="72"
        viewBox="0 0 126 88"
        fill="none"
        class="floral-botanical"
        aria-hidden="true"
      >
        <path
          d="M10 74C28 52 54 32 90 16C101 11 111 8 120 7"
          stroke="#9DB0A5"
          stroke-width="1.15"
          stroke-linecap="round"
        />
        <path
          d="M36 48C27 38 29 26 40 21C45 31 43 41 36 48Z"
          stroke="#9DB0A5"
          stroke-width="1"
          fill="rgba(157,176,165,0.14)"
        />
        <path
          d="M64 29C58 18 62 8 73 6C75 15 71 24 64 29Z"
          stroke="#9DB0A5"
          stroke-width="1"
          fill="rgba(157,176,165,0.12)"
        />
        <path
          d="M54 38C68 37 78 42 82 51C70 51 60 46 54 38Z"
          stroke="#9DB0A5"
          stroke-width="1"
          fill="rgba(157,176,165,0.12)"
        />
        <circle
          cx="98"
          cy="14"
          r="2.6"
          fill="#C25B56"
          opacity="0.72"
        />
        <circle
          cx="86"
          cy="26"
          r="1.9"
          fill="#C25B56"
          opacity="0.52"
        />
      </svg>

      <!-- 头部：左侧留白题旨 + 右侧竖排古籍题签 -->
      <header class="floral-header">
        <div class="floral-header__main">
          <p class="floral-date">{{ model.periodFull }}</p>
          <h1 class="floral-title">{{ model.settings.title }}</h1>
          <p
            v-if="model.settings.showStreamerBadge && model.streamerName"
            class="floral-from"
          >
            {{ model.streamerName }} 敬致
            <span
              v-if="model.summary.mode === 'live' && model.summary.liveTitle"
              class="floral-from__live"
            >
              · {{ model.summary.liveTitle }}
            </span>
          </p>
        </div>

        <aside class="floral-label-tag">
          <span>{{ model.settings.subtitle }}</span>
        </aside>
      </header>

      <!-- 轻盈细竹格摘要行 -->
      <section class="floral-summary">
        <div class="floral-summary__item">
          <span class="floral-summary__k">时日</span>
          <strong class="floral-summary__v">{{ model.periodShort }}</strong>
        </div>
        <div class="floral-summary__item">
          <span class="floral-summary__k">芳名</span>
          <strong class="floral-summary__v">{{ model.audienceLabel }}</strong>
        </div>
        <div class="floral-summary__item">
          <span class="floral-summary__k">礼数</span>
          <strong class="floral-summary__v">{{ model.totalShownItems }} 份</strong>
        </div>
      </section>

      <!-- 花笺清单正文 -->
      <ol class="floral-list">
        <li
          v-for="(user, idx) in model.users"
          :key="user.ouId"
          class="floral-row"
        >
          <span
            v-if="model.settings.showRankNumber"
            class="floral-row__idx"
          >
            {{ String(idx + 1).padStart(2, '0') }}
          </span>

          <ThankYouAvatar
            v-if="model.settings.showAvatar"
            :u-face="user.uFace"
            :uid="user.uid"
            :name="user.uName"
            :size="30"
            border-color="rgba(107, 127, 117, 0.3)"
            fallback-bg="#E2EAE3"
            fallback-color="#354C44"
          />

          <div class="floral-row__body">
            <div class="floral-row__top">
              <span class="floral-row__name">{{ user.uName }}</span>
              <span class="floral-row__count">{{ user.totalCount }} 份</span>
            </div>
            <div class="floral-row__gifts">
              <span
                v-for="item in user.items"
                :key="`${item.kind}:${item.name}`"
                class="floral-gift"
              >
                <ThankYouItemIcon
                  :item="item"
                  :size="15"
                  tone="light"
                />
                <span>{{ item.name }}</span>
                <span class="floral-gift__x">×{{ item.count }}</span>
              </span>
            </div>
          </div>
        </li>
      </ol>

      <!-- 书信尾款与朱红篆风方印 -->
      <footer class="floral-footer">
        <div class="floral-total-line">
          <span>此间共承</span>
          <strong>{{ model.totalShownItems }}</strong>
          <span>份深情厚意</span>
        </div>

        <div class="floral-signoff">
          <p class="floral-closing">{{ model.settings.closing }}</p>
          <div
            v-if="stampChars.length > 0"
            class="floral-chop"
          >
            <span
              v-for="(ch, i) in stampChars"
              :key="i"
              class="floral-chop__char"
            >
              {{ ch }}
            </span>
          </div>
        </div>

        <div
          v-if="model.settings.showFooterSerial"
          class="floral-colophon"
        >
          <span>{{ model.generatedDateText }} 记</span>
          <span>{{ model.serialNumber }}</span>
        </div>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.floral-stage {
  width: 540px;
  padding: 22px;
  background-color: #e4eae3;
  background-image: linear-gradient(160deg, #e7ede6 0%, #dde5dc 100%);
  color: #2b3d38;
  font-family: 'Noto Serif SC', 'ZCOOL XiaoWei', 'Source Han Serif SC', Georgia, serif;
  box-sizing: border-box;
}

.floral-sheet {
  position: relative;
  background-color: #f4f7f2;
  background-image: repeating-linear-gradient(
    90deg,
    transparent 0px,
    transparent 44px,
    rgba(130, 152, 140, 0.08) 44px,
    rgba(130, 152, 140, 0.08) 45px
  );
  border: 1px solid rgba(107, 127, 117, 0.34);
  padding: 36px 32px 28px;
  overflow: hidden;
}

.floral-botanical {
  position: absolute;
  top: 6px;
  left: 10px;
  pointer-events: none;
  opacity: 0.9;
}

.floral-header {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-top: 38px;
  padding-bottom: 20px;
}

.floral-header__main {
  flex: 1;
  min-width: 0;
}

.floral-date {
  margin: 0 0 8px;
  font-size: 11.5px;
  letter-spacing: 0.14em;
  color: #6d8177;
}

.floral-title {
  margin: 0;
  font-size: 32px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: #233530;
  line-height: 1.25;
}

.floral-from {
  margin: 10px 0 0;
  font-size: 12px;
  color: #5b7066;
  letter-spacing: 0.08em;
}

.floral-from__live {
  color: #7d9086;
}

.floral-label-tag {
  writing-mode: vertical-rl;
  border: 1px solid rgba(107, 127, 117, 0.45);
  outline: 1px solid rgba(107, 127, 117, 0.16);
  outline-offset: -3px;
  background: rgba(244, 247, 242, 0.92);
  padding: 10px 7px;
  font-size: 12px;
  letter-spacing: 0.28em;
  color: #3e534b;
  flex-shrink: 0;
}

.floral-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid rgba(107, 127, 117, 0.34);
  border-bottom: 1px solid rgba(107, 127, 117, 0.34);
  padding: 11px 0;
  margin-bottom: 18px;
}

.floral-summary__item {
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.floral-summary__k {
  font-size: 10.5px;
  letter-spacing: 0.2em;
  color: #788b81;
}

.floral-summary__v {
  font-size: 14.5px;
  font-weight: 600;
  color: #253833;
  font-variant-numeric: tabular-nums;
}

.floral-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.floral-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 13px;
  border-bottom: 1px solid rgba(107, 127, 117, 0.14);
}

.floral-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.floral-row__idx {
  width: 20px;
  padding-top: 6px;
  font-size: 11px;
  color: #82968c;
  text-align: right;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.floral-row__body {
  flex: 1;
  min-width: 0;
}

.floral-row__top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.floral-row__name {
  font-size: 14.5px;
  font-weight: 600;
  color: #233530;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.floral-row__count {
  font-size: 12px;
  color: #5b7267;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.floral-row__gifts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
}

.floral-gift {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #4f635a;
}

.floral-gift__x {
  font-size: 11px;
  color: #81948a;
  font-variant-numeric: tabular-nums;
}

.floral-footer {
  margin-top: 24px;
  padding-top: 18px;
  border-top: 1px solid rgba(107, 127, 117, 0.3);
}

.floral-total-line {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
  font-size: 13px;
  color: #667b71;
  letter-spacing: 0.14em;
  margin-bottom: 18px;
}

.floral-total-line strong {
  font-size: 30px;
  font-weight: 700;
  color: #233530;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.floral-signoff {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.floral-closing {
  margin: 0;
  font-size: 13px;
  line-height: 1.9;
  color: #495d54;
  letter-spacing: 0.06em;
  flex: 1;
}

.floral-chop {
  width: 50px;
  height: 50px;
  background: #c25b56;
  color: #f7f4ee;
  border-radius: 3px;
  padding: 5px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(2, 1fr);
  align-items: center;
  justify-items: center;
  flex-shrink: 0;
  box-shadow: 0 0 0 1px rgba(194, 91, 86, 0.45) inset;
  transform: rotate(-2deg);
}

.floral-chop__char {
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
}

.floral-colophon {
  margin-top: 18px;
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  color: #82968c;
  letter-spacing: 0.08em;
}
</style>
