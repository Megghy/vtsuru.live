<script setup lang="ts">
import { computed } from 'vue'

import ThankYouAvatar from '../ThankYouAvatar.vue'
import ThankYouItemIcon from '../ThankYouItemIcon.vue'
import type { ThankYouRenderModel } from '../types'

const props = defineProps<{
  model: ThankYouRenderModel
}>()

const featuredUsers = computed(() => (props.model.users.length > 3 ? props.model.users.slice(0, 3) : props.model.users))
const ensembleUsers = computed(() => (props.model.users.length > 3 ? props.model.users.slice(3) : []))

const stampLines = computed(() =>
  props.model.settings.stampText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 2),
)

const romanRanks = ['I', 'II', 'III']
</script>

<template>
  <article class="playbill-stage">
    <div class="playbill-card">
      <!-- 顶部剧场拱形金线装饰 -->
      <header class="playbill-header">
        <svg
          width="220"
          height="28"
          viewBox="0 0 220 28"
          fill="none"
          class="playbill-arch"
          aria-hidden="true"
        >
          <path
            d="M12 24H76C86 24 94 6 110 6C126 6 134 24 144 24H208"
            stroke="#C8A86B"
            stroke-width="1"
            opacity="0.72"
          />
          <path
            d="M110 11L113.5 16L110 21L106.5 16L110 11Z"
            fill="#C8A86B"
          />
          <circle
            cx="84"
            cy="24"
            r="1.8"
            fill="#C8A86B"
            opacity="0.7"
          />
          <circle
            cx="136"
            cy="24"
            r="1.8"
            fill="#C8A86B"
            opacity="0.7"
          />
        </svg>

        <p class="playbill-eyebrow">{{ model.settings.subtitle }}</p>
        <h1 class="playbill-title">{{ model.settings.title }}</h1>

        <div class="playbill-program-meta">
          <span>{{ model.periodFull }}</span>
          <span
            v-if="model.settings.showStreamerBadge && model.streamerName"
            class="playbill-program-meta__host"
          >
            主演出 · {{ model.streamerName }}
          </span>
        </div>

        <p
          v-if="model.settings.showStreamerBadge && model.summary.mode === 'live' && model.summary.liveTitle"
          class="playbill-live-name"
        >
          《{{ model.summary.liveTitle }}》
        </p>
      </header>

      <!-- 场刊摘要条 -->
      <section class="playbill-strip">
        <div class="playbill-strip__cell">
          <span class="playbill-strip__label">演出档期</span>
          <strong class="playbill-strip__val">{{ model.periodShort }}</strong>
        </div>
        <div class="playbill-strip__sep" />
        <div class="playbill-strip__cell">
          <span class="playbill-strip__label">特别致谢</span>
          <strong class="playbill-strip__val">{{ model.audienceLabel }}</strong>
        </div>
        <div class="playbill-strip__sep" />
        <div class="playbill-strip__cell">
          <span class="playbill-strip__label">谢幕礼赠</span>
          <strong class="playbill-strip__val">{{ model.totalShownItems }} 份</strong>
        </div>
      </section>

      <!-- 领衔致谢（前 3 位） -->
      <section
        v-if="featuredUsers.length > 0"
        class="playbill-section"
      >
        <div class="playbill-section__head">
          <span class="playbill-section__line" />
          <span class="playbill-section__title">
            {{ ensembleUsers.length > 0 ? '领衔致谢' : '致谢名单' }}
          </span>
          <span class="playbill-section__line" />
        </div>

        <ol class="playbill-featured">
          <li
            v-for="(user, idx) in featuredUsers"
            :key="user.ouId"
            class="playbill-lead"
          >
            <div class="playbill-lead__top">
              <span
                v-if="model.settings.showRankNumber"
                class="playbill-lead__roman"
              >
                {{ romanRanks[idx] ?? idx + 1 }}
              </span>
              <ThankYouAvatar
                v-if="model.settings.showAvatar"
                :u-face="user.uFace"
                :uid="user.uid"
                :name="user.uName"
                :size="34"
                border-color="rgba(200, 168, 107, 0.6)"
                fallback-bg="#28221D"
                fallback-color="#E7D4AF"
              />
              <div class="playbill-lead__who">
                <strong class="playbill-lead__name">{{ user.uName }}</strong>
                <span class="playbill-lead__count">{{ user.totalCount }} 份心意</span>
              </div>
            </div>

            <div class="playbill-lead__gifts">
              <span
                v-for="item in user.items"
                :key="`${item.kind}:${item.name}`"
                class="playbill-gift"
              >
                <ThankYouItemIcon
                  :item="item"
                  :size="15"
                  tone="dark"
                />
                <span>{{ item.name }}</span>
                <span class="playbill-gift__x">×{{ item.count }}</span>
              </span>
            </div>
          </li>
        </ol>
      </section>

      <!-- 其余观众名单 -->
      <section
        v-if="ensembleUsers.length > 0"
        class="playbill-section"
      >
        <div class="playbill-section__head">
          <span class="playbill-section__line" />
          <span class="playbill-section__title">同席致谢</span>
          <span class="playbill-section__line" />
        </div>

        <ol class="playbill-ensemble">
          <li
            v-for="(user, idx) in ensembleUsers"
            :key="user.ouId"
            class="playbill-row"
          >
            <span
              v-if="model.settings.showRankNumber"
              class="playbill-row__idx"
            >
              {{ String(idx + 4).padStart(2, '0') }}
            </span>
            <ThankYouAvatar
              v-if="model.settings.showAvatar"
              :u-face="user.uFace"
              :uid="user.uid"
              :name="user.uName"
              :size="26"
              border-color="rgba(200, 168, 107, 0.3)"
              fallback-bg="#26201B"
              fallback-color="#D8C8B0"
            />
            <div class="playbill-row__main">
              <div class="playbill-row__line1">
                <span class="playbill-row__name">{{ user.uName }}</span>
                <span class="playbill-row__leader" />
                <span class="playbill-row__total">{{ user.totalCount }} 份</span>
              </div>
              <div class="playbill-row__gifts">
                <span
                  v-for="item in user.items"
                  :key="`${item.kind}:${item.name}`"
                  class="playbill-gift playbill-gift--compact"
                >
                  <ThankYouItemIcon
                    :item="item"
                    :size="14"
                    tone="dark"
                  />
                  <span>{{ item.name }}</span>
                  <span class="playbill-gift__x">×{{ item.count }}</span>
                </span>
              </div>
            </div>
          </li>
        </ol>
      </section>

      <!-- 底部谢幕总计与菱形徽章 -->
      <footer class="playbill-footer">
        <div class="playbill-encore">
          <span class="playbill-encore__word">本场共收</span>
          <strong class="playbill-encore__num">{{ model.totalShownItems }}</strong>
          <span class="playbill-encore__word">份心意</span>
        </div>

        <div class="playbill-closing-row">
          <p class="playbill-closing">{{ model.settings.closing }}</p>
          <div
            v-if="stampLines.length > 0"
            class="playbill-diamond-wrap"
          >
            <div class="playbill-diamond">
              <div class="playbill-diamond__text">
                <span
                  v-for="(line, i) in stampLines"
                  :key="i"
                >
                  {{ line }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="model.settings.showFooterSerial"
          class="playbill-colophon"
        >
          <span>{{ model.generatedDateText }}</span>
          <span>✦</span>
          <span>{{ model.serialNumber }}</span>
        </div>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.playbill-stage {
  width: 540px;
  padding: 20px;
  background-color: #110f0e;
  background-image:
    radial-gradient(ellipse at 50% 0%, rgba(200, 168, 107, 0.14) 0%, transparent 55%),
    radial-gradient(rgba(242, 233, 218, 0.04) 1px, transparent 0);
  background-size: 100% 100%, 18px 18px;
  color: #f2e9da;
  font-family: 'Noto Serif SC', 'Source Han Serif SC', Georgia, serif;
  box-sizing: border-box;
}

.playbill-card {
  background: #171412;
  border: 1px solid rgba(200, 168, 107, 0.44);
  outline: 1px solid rgba(200, 168, 107, 0.16);
  outline-offset: -7px;
  padding: 32px 30px 26px;
}

.playbill-header {
  text-align: center;
  padding-bottom: 20px;
}

.playbill-arch {
  display: block;
  margin: 0 auto 10px;
}

.playbill-eyebrow {
  margin: 0 0 8px;
  font-size: 11px;
  letter-spacing: 0.34em;
  color: #c8a86b;
}

.playbill-title {
  margin: 0;
  font-size: 32px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: #f7efe0;
}

.playbill-program-meta {
  margin-top: 10px;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-family: 'Cormorant Garamond', 'Noto Serif SC', serif;
  font-size: 13px;
  color: #b7a892;
  letter-spacing: 0.08em;
}

.playbill-program-meta__host {
  color: #d8bf8c;
}

.playbill-live-name {
  margin: 6px 0 0;
  font-size: 12px;
  color: #9e8e78;
}

.playbill-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid rgba(200, 168, 107, 0.34);
  border-bottom: 1px solid rgba(200, 168, 107, 0.34);
  padding: 12px 6px;
}

.playbill-strip__cell {
  flex: 1;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.playbill-strip__sep {
  width: 1px;
  height: 24px;
  background: rgba(200, 168, 107, 0.24);
}

.playbill-strip__label {
  font-size: 10.5px;
  letter-spacing: 0.16em;
  color: #9f8f79;
}

.playbill-strip__val {
  font-size: 14.5px;
  font-weight: 600;
  color: #f3e6cf;
  font-variant-numeric: tabular-nums;
}

.playbill-section {
  margin-top: 22px;
}

.playbill-section__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.playbill-section__line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(200, 168, 107, 0.45), transparent);
}

.playbill-section__title {
  font-size: 11px;
  letter-spacing: 0.26em;
  color: #c8a86b;
}

.playbill-featured {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.playbill-lead {
  padding: 12px 14px;
  background: linear-gradient(135deg, rgba(200, 168, 107, 0.1), rgba(126, 45, 50, 0.08));
  border: 1px solid rgba(200, 168, 107, 0.28);
}

.playbill-lead__top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 9px;
}

.playbill-lead__roman {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 18px;
  font-weight: 700;
  color: #d6b676;
  width: 22px;
  text-align: center;
  flex-shrink: 0;
}

.playbill-lead__who {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.playbill-lead__name {
  font-size: 15.5px;
  font-weight: 600;
  color: #fbf3e6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.playbill-lead__count {
  font-size: 12px;
  color: #d6b676;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.playbill-lead__gifts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding-left: 32px;
}

.playbill-ensemble {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.playbill-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.playbill-row__idx {
  width: 20px;
  padding-top: 4px;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 13px;
  font-weight: 600;
  color: #97856d;
  text-align: right;
  flex-shrink: 0;
}

.playbill-row__main {
  flex: 1;
  min-width: 0;
}

.playbill-row__line1 {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 5px;
}

.playbill-row__name {
  font-size: 14px;
  font-weight: 600;
  color: #efe4d2;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.playbill-row__leader {
  flex: 1;
  border-bottom: 1px dotted rgba(200, 168, 107, 0.25);
  transform: translateY(-3px);
  min-width: 12px;
}

.playbill-row__total {
  font-size: 12px;
  color: #c8a86b;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.playbill-row__gifts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 11px;
}

.playbill-gift {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #d7cab5;
}

.playbill-gift--compact {
  font-size: 11.5px;
  color: #bfb09a;
}

.playbill-gift__x {
  font-size: 11px;
  color: #9e8d75;
  font-variant-numeric: tabular-nums;
}

.playbill-footer {
  margin-top: 26px;
  padding-top: 18px;
  border-top: 1px solid rgba(200, 168, 107, 0.3);
}

.playbill-encore {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
  margin-bottom: 18px;
}

.playbill-encore__word {
  font-size: 12px;
  letter-spacing: 0.16em;
  color: #a99880;
}

.playbill-encore__num {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 38px;
  font-weight: 700;
  color: #dfc184;
  line-height: 0.9;
}

.playbill-closing-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.playbill-closing {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.85;
  color: #c7b8a2;
  flex: 1;
}

.playbill-diamond-wrap {
  width: 62px;
  height: 62px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.playbill-diamond {
  width: 48px;
  height: 48px;
  border: 1.3px solid #c8a86b;
  background: rgba(126, 45, 50, 0.34);
  transform: rotate(45deg);
  display: flex;
  align-items: center;
  justify-content: center;
}

.playbill-diamond__text {
  transform: rotate(-45deg);
  display: flex;
  flex-direction: column;
  align-items: center;
  color: #ebd3a1;
  font-size: 10px;
  letter-spacing: 0.1em;
  line-height: 1.25;
}

.playbill-colophon {
  margin-top: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 10.5px;
  color: #7d6f5d;
  letter-spacing: 0.08em;
}
</style>
