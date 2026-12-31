<script setup lang="ts">
import {
  CalendarCheck,
  ChevronRight,
  Crown,
  Folder,
  Gift,
  Plus,
  ReceiptText,
  RefreshCw as ArrowSync24Regular,
  RotateCcw,
  Search as Search24Regular,
  ShoppingCart as Cart24Regular,
  SlidersHorizontal,
  Ticket,
  Trophy as Trophy24Regular,
  User as Person24Regular,
} from 'lucide-vue-next'
import { useDebounceFn } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isLoadingAccount } from '@/api/account'
import { cookie } from '@/api/auth'
import type { ResponsePointGoodModel } from '@/api/client-types'
import { getApiCheckinRanking, postApiCheckinCheckIn } from '@/api/generated/check-in/check-in'
import { getApiPointUserGetAllPoint } from '@/api/generated/point/point'
import {
  FunctionTypes,
  GoodsTypes,
  type ResponsePointOrder2UserModel,
  type ResponseUserCheckInModel,
  type ResponseUserInfo,
} from '@/api/generated/model'
import { fetchUserUnclaimedGrantCount, userUnclaimedGrantCount } from '@/api/point-grants'
import {
  buildGoodsCategoryMap,
  buildGoodsCategoryTree,
  CATEGORY_FILTER_ALL,
  CATEGORY_FILTER_UNCATEGORIZED,
  computeCategoryCounts,
  fetchGoodsCategories,
  getCategoryPathLabel,
  type GoodsCategoryModel,
  matchesGoodsCategoryFilter,
} from '@/api/point-categories'
import PointCartSheet from '@/domains/points/PointCartSheet.vue'
import PointGoodsCategoryNav from '@/domains/points/PointGoodsCategoryNav.vue'
import PointGoodsExchangeDialog from '@/domains/points/PointGoodsExchangeDialog.vue'
import PointGoodsItem from '@/domains/points/PointGoodsItem.vue'
import PointOrderSuccessDialog from '@/domains/points/PointOrderSuccessDialog.vue'
import PointRedeemCodeDialog from '@/domains/points/PointRedeemCodeDialog.vue'
import { usePointCart } from '@/domains/points/usePointCart'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Skeleton } from '@/shared/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, getUserErrorMessage, NavigateToNewTab, toast } from '@/shared/utils'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const props = defineProps<{
  userInfo: ResponseUserInfo
}>()

const route = useRoute()
const router = useRouter()
const useAuth = useBiliAuth()
const isLoading = ref(true)
const biliAuth = computed(() => useAuth.biliAuth)
const isAuthHydrating = computed(
  () => !useAuth.isAuthed && ((isLoadingAccount.value && Boolean(cookie.value?.cookie)) || useAuth.isLoading),
)

// --- 响应式状态 ---
const goods = ref<ResponsePointGoodModel[]>([])
const categories = ref<GoodsCategoryModel[]>([])
const currentPoint = ref<number>(-1)
const currentGoods = ref<ResponsePointGoodModel>()
const showBuyModal = ref(false)
const showCart = ref(false)
const successOrders = ref<ResponsePointOrder2UserModel[]>([])
const showSuccess = ref(false)
const showRedeemDialog = ref(false)
const pendingRedeemCode = ref('')
const showCheckInRankingModal = ref(false)
const isLoadingRanking = ref(false)
const checkInRankingList = ref<ResponseUserCheckInModel[]>([])
const showMobileFilterSheet = ref(false)
const checkedInToday = ref(false)
const checkInStreak = ref(0)
const isCheckingIn = ref(false)
const isCheckInRankingEnabled = computed(() =>
  Boolean(props.userInfo.extra?.enableFunctions?.includes(FunctionTypes.CheckInRanking)),
)

const chinaDayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' })

let pointReqSeq = 0
let checkInReqSeq = 0

async function refreshCheckInStatus() {
  const seq = ++checkInReqSeq
  const expectedAuthId = biliAuth.value.id
  if (!useAuth.isAuthed || !expectedAuthId) return
  try {
    const headers = Object.fromEntries(await useAuth.getBiliAuthHeaders())
    const res = await getApiPointUserGetAllPoint({ headers })
    if (seq !== checkInReqSeq || !useAuth.isAuthed || biliAuth.value.id !== expectedAuthId) return
    if (res.code === 200 && res.data) {
      const summary = res.data.find((entry) => entry.owner.id === props.userInfo.id)
      const lastTs = summary?.lastCheckInAt
        ? summary.lastCheckInAt > 1e12
          ? summary.lastCheckInAt
          : summary.lastCheckInAt * 1000
        : null
      checkedInToday.value = lastTs !== null && chinaDayFormatter.format(lastTs) === chinaDayFormatter.format(Date.now())
      checkInStreak.value = summary?.consecutiveCheckInDays ?? 0
    }
  } catch {
    // 签到状态不可用时静默跳过
  }
}

async function handleQuickCheckIn() {
  if (!useAuth.isAuthed || isCheckingIn.value) return
  const expectedAuthId = biliAuth.value.id
  const expectedCheckInSeq = checkInReqSeq
  isCheckingIn.value = true
  try {
    const headers = Object.fromEntries(await useAuth.getBiliAuthHeaders())
    const res = await postApiCheckinCheckIn({ vId: props.userInfo.id }, { headers })
    if (expectedCheckInSeq !== checkInReqSeq || !useAuth.isAuthed || biliAuth.value.id !== expectedAuthId) return
    if (res.code === 200 && res.data?.success) {
      checkedInToday.value = true
      checkInStreak.value = res.data.consecutiveDays ?? checkInStreak.value + 1
      const pts = res.data.points ? `，获得 ${res.data.points} 积分` : ''
      toast.success(`签到成功（连续 ${checkInStreak.value} 天${pts}）`)
      await refreshCurrentPoint()
      if (showCheckInRankingModal.value) {
        void openCheckInRanking()
      }
    } else {
      const rawMsg = res.data?.message || res.message || ''
      if (rawMsg.includes('已经签到')) {
        checkedInToday.value = true
      }
      toast.info(getUserErrorMessage(rawMsg, '签到失败'))
    }
  } catch (err) {
    if (expectedCheckInSeq !== checkInReqSeq || !useAuth.isAuthed || biliAuth.value.id !== expectedAuthId) return
    toast.error(getUserErrorMessage(err, '签到失败'))
  } finally {
    isCheckingIn.value = false
  }
}

async function openCheckInRanking() {
  showCheckInRankingModal.value = true
  isLoadingRanking.value = true
  try {
    const res = await getApiCheckinRanking({ vId: props.userInfo.id, count: 50 })
    if (res.code === 200 && res.data) {
      checkInRankingList.value = res.data
    } else {
      toast.error(getUserErrorMessage(res.message, '获取签到排行榜失败'))
    }
  } catch (err) {
    console.error(err)
    toast.error(formatUserError('获取签到排行榜失败', err))
  } finally {
    isLoadingRanking.value = false
  }
}

const cart = usePointCart(props.userInfo.id)
const { count: cartCount } = cart

function canQuickAddToCart(item: ResponsePointGoodModel) {
  return (
    useAuth.isAuthed &&
    !isGrantOnly(item) &&
    item.type !== GoodsTypes.Service &&
    !(item.subItems?.length) &&
    getTooltip(item) === '开始兑换'
  )
}

function quickAddToCart(item: ResponsePointGoodModel) {
  const existing = cart.find(item.id)
  cart.put({
    goodsId: item.id,
    count: existing ? existing.count : 1,
    remark: existing?.remark,
  })
  toast.success(existing ? '已在购物车中' : `已将「${item.name}」加入购物车`)
}

// 筛选相关状态
const initialCategoryQuery = typeof route.query.category === 'string' && route.query.category.trim()
  ? route.query.category.trim()
  : CATEGORY_FILTER_ALL
const selectedCategory = ref<string>(initialCategoryQuery)
const selectedType = ref<string>('all')
const selectedTag = ref<string>()
const onlyCanBuy = ref(false)
const onlyGuardFree = ref(false)
const ignoreGuard = ref(false)
const sortOrder = ref<string>('default')
const searchKeyword = ref('')
const debouncedSearchKeyword = ref('')

const updateSearch = useDebounceFn((value: string) => {
  debouncedSearchKeyword.value = value
}, 250)

watch(searchKeyword, (newVal) => {
  updateSearch(newVal)
})

watch(selectedCategory, (val) => {
  const nextQuery = { ...route.query }
  if (!val || val === CATEGORY_FILTER_ALL) {
    delete nextQuery.category
  } else {
    nextQuery.category = val
  }
  void router.replace({ query: nextQuery })
})

const publicGoods = computed(() =>
  goods.value.filter((item) => !isGrantOnly(item) || Boolean(item.showGrantOnlyInShop || item.setting?.showGrantOnlyInShop)),
)

// --- 分类树与统计 ---
const categoryTree = computed(() => buildGoodsCategoryTree(categories.value))
const categoryMap = computed(() => buildGoodsCategoryMap(categories.value))
const hasCategories = computed(() => categoryTree.value.length > 0)
const categoryCounts = computed(() => computeCategoryCounts(publicGoods.value, categoryTree.value))

function getGoodsCategoryLabel(categoryId: number | null | undefined): string {
  return getCategoryPathLabel(categoryId, categoryMap.value)
}

// 分类面包屑（当前选中的分类路径）
const activeCategoryBreadcrumb = computed<Array<{ label: string; value: string }>>(() => {
  if (selectedCategory.value === CATEGORY_FILTER_ALL) return []
  if (selectedCategory.value === CATEGORY_FILTER_UNCATEGORIZED) {
    return [{ label: '其他 / 未分类', value: CATEGORY_FILTER_UNCATEGORIZED }]
  }
  const cat = categoryMap.value.get(Number(selectedCategory.value))
  if (!cat) return []
  if (cat.parentId) {
    const parent = categoryMap.value.get(cat.parentId)
    if (parent) {
      return [
        { label: parent.name, value: String(parent.id) },
        { label: cat.name, value: String(cat.id) },
      ]
    }
  }
  return [{ label: cat.name, value: String(cat.id) }]
})

async function refreshCurrentPoint() {
  const seq = ++pointReqSeq
  const expectedAuthId = biliAuth.value.id
  if (!useAuth.isAuthed || !expectedAuthId) return
  try {
    const p = await useAuth.GetSpecificPoint(props.userInfo.id)
    if (seq !== pointReqSeq || !useAuth.isAuthed || biliAuth.value.id !== expectedAuthId) return
    currentPoint.value = p ?? -1
  } catch {
    if (seq !== pointReqSeq) return
    currentPoint.value = -1
  }
}

const formattedCurrentPoint = computed(() => {
  if (currentPoint.value < 0) return currentPoint.value
  return Number(currentPoint.value.toFixed(2))
})

const currentRoomGuardLevel = computed(() => biliAuth.value.guardInfo?.[props.userInfo.id] ?? 0)

const currentRoomGuardLabel = computed(() => {
  switch (currentRoomGuardLevel.value) {
    case 1:
      return '总督'
    case 2:
      return '提督'
    case 3:
      return '舰长'
    default:
      return ''
  }
})

// 仅统计当前分类范围内的商品（便于标签筛选跟随分类收敛）
const categoryScopedGoods = computed(() =>
  publicGoods.value.filter((item) => matchesGoodsCategoryFilter(item.categoryId, selectedCategory.value, categoryTree.value)),
)

const availableTypes = computed(() => {
  const set = new Set(publicGoods.value.map((g) => g.type))
  return [
    { value: String(GoodsTypes.Physical), label: '实物', visible: set.has(GoodsTypes.Physical) },
    { value: String(GoodsTypes.Virtual), label: '虚拟', visible: set.has(GoodsTypes.Virtual) },
    { value: String(GoodsTypes.Service), label: '服务', visible: set.has(GoodsTypes.Service) },
  ].filter((t) => t.visible)
})

const tags = computed(() => {
  const source = hasCategories.value ? categoryScopedGoods.value : publicGoods.value
  return Array.from(new Set(source.flatMap((g) => g.tags ?? []).filter(Boolean)))
})

// 切换分类后如果当前选中标签在新分类下已不存在，自动清除避免误筛空
watch(tags, (nextTags) => {
  if (selectedTag.value && !nextTags.includes(selectedTag.value)) {
    selectedTag.value = undefined
  }
})

const activeFilterCount = computed(() => {
  let n = 0
  if (selectedType.value !== 'all') n++
  if (selectedTag.value) n++
  if (onlyCanBuy.value) n++
  if (onlyGuardFree.value) n++
  if (ignoreGuard.value) n++
  if (sortOrder.value !== 'default') n++
  return n
})

const hasActiveFilters = computed(
  () =>
    selectedCategory.value !== CATEGORY_FILTER_ALL ||
    activeFilterCount.value > 0 ||
    Boolean(searchKeyword.value.trim()),
)

const selectedItems = computed(() => {
  const kw = debouncedSearchKeyword.value.trim().toLowerCase()
  const filteredItems = categoryScopedGoods.value
    .filter((item) => selectedType.value === 'all' || String(item.type) === selectedType.value)
    .filter((item) => !selectedTag.value || (item.tags ?? []).includes(selectedTag.value))
    .filter((item) => !onlyCanBuy.value || getTooltip(item) === '开始兑换')
    .filter((item) => !onlyGuardFree.value || (!isGrantOnly(item) && (item.hasGuardFreePrivilege || item.canFreeBuy)))
    .filter((item) => !ignoreGuard.value || isGrantOnly(item) || (item.allowGuardLevel ?? item.setting?.allowGuardLevel ?? 0) <= 0)
    .filter((item) => {
      if (!kw) return true
      return (
        item.name.toLowerCase().includes(kw) ||
        Boolean(item.description && item.description.toLowerCase().includes(kw)) ||
        (item.tags ?? []).some((t) => t.toLowerCase().includes(kw)) ||
        getGoodsCategoryLabel(item.categoryId).toLowerCase().includes(kw)
      )
    })

  const compare = (() => {
    switch (sortOrder.value) {
      case 'price_asc':
        return (a: ResponsePointGoodModel, b: ResponsePointGoodModel) => {
          const ga = isGrantOnly(a)
          const gb = isGrantOnly(b)
          if (ga !== gb) return ga ? 1 : -1
          return ga ? 0 : a.price - b.price
        }
      case 'price_desc':
        return (a: ResponsePointGoodModel, b: ResponsePointGoodModel) => {
          const ga = isGrantOnly(a)
          const gb = isGrantOnly(b)
          if (ga !== gb) return ga ? 1 : -1
          return ga ? 0 : b.price - a.price
        }
      case 'name_asc':
        return (a: ResponsePointGoodModel, b: ResponsePointGoodModel) => a.name.localeCompare(b.name)
      case 'recent':
        return (a: ResponsePointGoodModel, b: ResponsePointGoodModel) => b.createAt - a.createAt
      default:
        return undefined
    }
  })()

  return filteredItems
    .map((item, index) => ({ item, index }))
    .toSorted((a, b) => {
      if (a.item.isPinned !== b.item.isPinned) return a.item.isPinned ? -1 : 1
      return (compare?.(a.item, b.item) ?? 0) || a.index - b.index
    })
    .map(({ item }) => item)
})

interface GoodsCategorySection {
  key: string
  title: string
  targetCategory?: string
  items: ResponsePointGoodModel[]
  showSubCategoryBadge: boolean
}

// 仅在「默认排序 + 无搜索词 +（全部视图 或 含二级子类的一级大类）」且存在 ≥2 个非空分组时自动分段
const groupedSections = computed<GoodsCategorySection[] | null>(() => {
  if (!hasCategories.value || sortOrder.value !== 'default' || debouncedSearchKeyword.value.trim()) {
    return null
  }

  const items = selectedItems.value
  if (items.length === 0) return null

  // 场景 1：全部礼物 -> 按一级分类分段
  if (selectedCategory.value === CATEGORY_FILTER_ALL) {
    const childToRootId = new Map<number, number>()
    const rootBuckets = new Map<number, ResponsePointGoodModel[]>()
    for (const root of categoryTree.value) {
      rootBuckets.set(root.id, [])
      for (const child of root.children) {
        childToRootId.set(child.id, root.id)
      }
    }

    const uncategorizedItems: ResponsePointGoodModel[] = []
    for (const item of items) {
      const cid = item.categoryId
      if (cid != null && rootBuckets.has(cid)) {
        rootBuckets.get(cid)!.push(item)
      } else if (cid != null && childToRootId.has(cid)) {
        rootBuckets.get(childToRootId.get(cid)!)!.push(item)
      } else {
        uncategorizedItems.push(item)
      }
    }

    const sections: GoodsCategorySection[] = []
    for (const root of categoryTree.value) {
      const bucket = rootBuckets.get(root.id)
      if (bucket && bucket.length > 0) {
        sections.push({
          key: `root-${root.id}`,
          title: root.name,
          targetCategory: String(root.id),
          items: bucket,
          showSubCategoryBadge: true,
        })
      }
    }
    if (uncategorizedItems.length > 0) {
      sections.push({
        key: 'uncategorized',
        title: '其他 / 未分类',
        targetCategory: CATEGORY_FILTER_UNCATEGORIZED,
        items: uncategorizedItems,
        showSubCategoryBadge: false,
      })
    }

    return sections.length >= 2 ? sections : null
  }

  // 场景 2：选中包含二级子分类的一级大类 -> 按二级子分类分段
  const selectedRoot = categoryTree.value.find(
    (r) => String(r.id) === selectedCategory.value && r.children.length > 0,
  )
  if (!selectedRoot) return null

  const childBuckets = new Map<number, ResponsePointGoodModel[]>()
  for (const child of selectedRoot.children) {
    childBuckets.set(child.id, [])
  }
  const directItems: ResponsePointGoodModel[] = []
  for (const item of items) {
    if (item.categoryId != null && childBuckets.has(item.categoryId)) {
      childBuckets.get(item.categoryId)!.push(item)
    } else {
      directItems.push(item)
    }
  }

  const sections: GoodsCategorySection[] = []
  for (const child of selectedRoot.children) {
    const bucket = childBuckets.get(child.id)
    if (bucket && bucket.length > 0) {
      sections.push({
        key: `child-${child.id}`,
        title: child.name,
        targetCategory: String(child.id),
        items: bucket,
        showSubCategoryBadge: false,
      })
    }
  }
  if (directItems.length > 0) {
    sections.push({
      key: `direct-${selectedRoot.id}`,
      title: `其他${selectedRoot.name}`,
      items: directItems,
      showSubCategoryBadge: false,
    })
  }

  return sections.length >= 2 ? sections : null
})

interface GoodsDisplaySection extends GoodsCategorySection {
  showHeader: boolean
}

const displaySections = computed<GoodsDisplaySection[]>(() => {
  if (groupedSections.value) {
    return groupedSections.value.map((s) => ({ ...s, showHeader: true }))
  }
  return [
    {
      key: 'flat',
      title: '',
      items: selectedItems.value,
      showSubCategoryBadge: false,
      showHeader: false,
    },
  ]
})

const goodsContentSwapKey = computed(() => {
  if (isLoading.value) return 'loading'
  if (selectedItems.value.length === 0) return 'empty'
  return `list-${selectedCategory.value}`
})

const rankingContentSwapKey = computed(() => {
  if (isLoadingRanking.value) return 'loading'
  if (checkInRankingList.value.length === 0) return 'empty'
  return 'list'
})

function getCardCategoryBadge(item: ResponsePointGoodModel, section: GoodsDisplaySection): string {
  if (section.showHeader) {
    if (!section.showSubCategoryBadge || !item.categoryId) return ''
    const cat = categoryMap.value.get(item.categoryId)
    // 一级分段内仅展示二级子类名，避免重复显示一级标题
    return cat?.parentId ? cat.name : ''
  }
  return selectedCategory.value === CATEGORY_FILTER_ALL ? getGoodsCategoryLabel(item.categoryId) : ''
}

function isGrantOnly(item: ResponsePointGoodModel): boolean {
  return Boolean(item.grantOnly || item.setting?.grantOnly)
}

function getTooltip(item: ResponsePointGoodModel): string {
  if (isGrantOnly(item)) {
    return '仅限定向发放，不可积分兑换'
  }
  if (!item.canPurchase && item.cannotPurchaseReason) {
    return item.cannotPurchaseReason
  }

  if (!biliAuth.value.id) return '请先进行账号认证'

  const hasSubs = (item.subItems?.length ?? 0) > 0
  if (hasSubs) {
    const available = (item.subItems ?? []).filter((s) => s.count == null || s.count > 0)
    if (!available.length) return '库存不足'
    const minPrice = Math.min(...available.map((s) => Number(s.price)))
    if (minPrice > 0 && !item.canFreeBuy && (currentPoint.value ?? 0) < minPrice)
      return `积分不足(最低需要${minPrice}, 当前${currentPoint.value ?? 0})`
  } else {
    if ((item?.count ?? Number.MAX_VALUE) <= 0) return '库存不足'
    if (!item.isAllowRebuy && item.hasPurchased) return '该礼物不允许重复兑换'
    if (item.purchasedCount >= (item.maxBuyCount ?? Number.MAX_VALUE)) return `已达兑换上限(${item.maxBuyCount})`
    if (item.price > 0 && !item.canFreeBuy && (currentPoint.value ?? 0) < item.price)
      return `积分不足(需要${item.price}, 当前${currentPoint.value ?? 0})`
  }

  return '开始兑换'
}

function onBuyClick(good: ResponsePointGoodModel) {
  currentGoods.value = good
  showBuyModal.value = true
}

async function onExchangeSuccess(orders: ResponsePointOrder2UserModel[]) {
  successOrders.value = orders
  showSuccess.value = true
  await refreshCurrentPoint()
  goods.value = await useAuth.GetGoods(props.userInfo.id)
}

async function onRedeemCodeSuccess() {
  await refreshCurrentPoint()
  goods.value = await useAuth.GetGoods(props.userInfo.id)
}

function tryOpenDeepLinkRedeem() {
  const raw = route.query.redeem
  const code = typeof raw === 'string' ? raw.trim() : ''
  if (!code || !useAuth.isAuthed) return
  pendingRedeemCode.value = code
  showRedeemDialog.value = true
  const nextQuery = { ...route.query }
  delete nextQuery.redeem
  void router.replace({ query: nextQuery })
}

watch(
  [() => route.query.redeem, () => useAuth.isAuthed],
  () => {
    tryOpenDeepLinkRedeem()
  },
  { immediate: true },
)

function gotoAuthPage() {
  void router.push({ name: 'bili-user-points' })
}

function tryOpenDeepLinkGoods() {
  const rawId = Number(route.query.goodsId)
  if (!Number.isFinite(rawId) || rawId <= 0 || !publicGoods.value.length) return
  const matched = publicGoods.value.find((g) => g.id === rawId)
  if (!matched) return
  currentGoods.value = matched
  showBuyModal.value = true
  const nextQuery = { ...route.query }
  delete nextQuery.goodsId
  void router.replace({ query: nextQuery })
}

watch(
  [() => route.query.goodsId, publicGoods],
  () => {
    tryOpenDeepLinkGoods()
  },
  { immediate: true },
)

function clearFilters() {
  selectedCategory.value = CATEGORY_FILTER_ALL
  selectedType.value = 'all'
  selectedTag.value = undefined
  searchKeyword.value = ''
  debouncedSearchKeyword.value = ''
  onlyCanBuy.value = false
  onlyGuardFree.value = false
  ignoreGuard.value = false
  sortOrder.value = 'default'
}

let authSyncSeq = 0
let lastSyncedAuthId = 0

async function syncAuthedUserData(refreshGoodsList = false) {
  const seq = ++authSyncSeq
  if (!useAuth.isAuthed) {
    lastSyncedAuthId = 0
    currentPoint.value = -1
    checkedInToday.value = false
    checkInStreak.value = 0
    return
  }
  if (!biliAuth.value.id) {
    await useAuth.getAuthInfo()
    if (seq !== authSyncSeq) return
  }
  const authedId = biliAuth.value.id
  if (!authedId || authedId === lastSyncedAuthId) return
  lastSyncedAuthId = authedId

  const headers = Object.fromEntries(await useAuth.getBiliAuthHeaders())
  if (seq !== authSyncSeq) return
  await Promise.all([
    refreshCurrentPoint(),
    refreshCheckInStatus(),
    fetchUserUnclaimedGrantCount(headers).catch(() => {}),
    refreshGoodsList
      ? useAuth.GetGoods(props.userInfo.id).then((list) => {
          if (seq === authSyncSeq) goods.value = list
        })
      : Promise.resolve(),
  ])
}

watch(
  () => [useAuth.isAuthed, biliAuth.value.id] as const,
  ([authed, authId]) => {
    if (!authed) {
      ++authSyncSeq
      ++pointReqSeq
      ++checkInReqSeq
      lastSyncedAuthId = 0
      currentPoint.value = -1
      checkedInToday.value = false
      checkInStreak.value = 0
      return
    }
    if (!isLoading.value && authId !== lastSyncedAuthId) {
      void syncAuthedUserData(true)
    }
  },
)

onMounted(async () => {
  isLoading.value = true
  try {
    await syncAuthedUserData(false)
    const initialAuthSeq = authSyncSeq
    const [goodsList, categoryList] = await Promise.all([
      useAuth.GetGoods(props.userInfo.id),
      fetchGoodsCategories(props.userInfo.id).catch((err) => {
        console.warn('[PointGoodsView] 获取礼物分类失败', err)
        return [] as GoodsCategoryModel[]
      }),
    ])
    categories.value = categoryList
    // 若加载期间发生登出导致身份变更，改用当前匿名身份重拉商品列表，避免残留旧账号已购状态
    if (initialAuthSeq !== authSyncSeq && !useAuth.isAuthed) {
      goods.value = await useAuth.GetGoods(props.userInfo.id)
    } else {
      goods.value = goodsList
    }

    // 若挂载期间账号/认证刚完成水合，补拉一次个人积分与已购状态
    if (useAuth.isAuthed && biliAuth.value.id !== lastSyncedAuthId) {
      void syncAuthedUserData(true)
    }

    // 若 URL 携带了已失效的分类 ID，自动回退到全部
    if (
      selectedCategory.value !== CATEGORY_FILTER_ALL &&
      selectedCategory.value !== CATEGORY_FILTER_UNCATEGORIZED &&
      !categoryList.some((c) => String(c.id) === selectedCategory.value)
    ) {
      selectedCategory.value = CATEGORY_FILTER_ALL
    }
  } catch (error) {
    console.error('Error loading initial data:', error)
    toast.error('加载礼物列表失败，请重试')
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <div class="w-full min-w-0 space-y-4">
    <!-- 顶部账号状态栏（已认证显示积分与快捷入口；未认证保持单行紧凑引导） -->
    <Card class="header-card bg-card/95 border-border/80">
      <CardContent class="p-3.5 text-xs">
        <div
          v-if="useAuth.isAuthed"
          class="user-status-bar flex flex-wrap items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 flex-wrap min-w-0">
            <div class="flex items-center gap-1.5 font-medium min-w-0">
              <component
                :is="Person24Regular"
                class="size-4 text-primary shrink-0"
              />
              <strong class="text-sm text-foreground truncate">{{ biliAuth.name }}</strong>
              <Badge
                v-if="currentRoomGuardLevel > 0"
                variant="secondary"
                size="xs"
                class="gap-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 border-0 shrink-0"
              >
                <Crown class="size-2.5" />
                {{ currentRoomGuardLabel }}
              </Badge>
            </div>

            <Separator
              orientation="vertical"
              class="h-4 hidden sm:block"
            />

            <div class="flex items-center gap-1 text-muted-foreground">
              <span>当前积分:</span>
              <strong
                v-if="currentPoint >= 0"
                class="text-primary font-mono tabular-nums text-sm"
              >
                {{ formattedCurrentPoint }}
              </strong>
              <span
                v-else
                class="italic text-muted-foreground"
              >
                加载中...
              </span>
            </div>
          </div>

          <div class="account-actions flex items-center gap-1.5 flex-wrap">
            <Button
              v-if="isCheckInRankingEnabled"
              :variant="checkedInToday ? 'secondary' : 'default'"
              :disabled="isCheckingIn"
              class="gap-1"
              @click="checkedInToday ? openCheckInRanking() : handleQuickCheckIn()"
            >
              <CalendarCheck class="size-3.5" />
              {{ checkedInToday ? `已签到 (${checkInStreak}天)` : '今日签到' }}
            </Button>
            <Button
              v-if="isCheckInRankingEnabled"
              variant="outline"
              class="gap-1"
              @click="openCheckInRanking"
            >
              <component
                :is="Trophy24Regular"
                class="size-3.5 text-amber-500"
              />
              签到榜
            </Button>
            <Button
              variant="outline"
              class="gap-1"
              @click="((pendingRedeemCode = ''), (showRedeemDialog = true))"
            >
              <Ticket class="size-3.5" />
              兑换码
            </Button>
            <Button
              variant="outline"
              class="relative gap-1"
              @click="showCart = true"
            >
              <component
                :is="Cart24Regular"
                class="size-3.5"
              />
              购物车
              <Badge
                v-if="cartCount"
                size="xs"
                class="absolute -top-1.5 -right-1.5 min-w-4 font-mono tabular-nums"
              >
                {{ cartCount }}
              </Badge>
            </Button>
            <Button
              variant="outline"
              class="gap-1"
              @click="router.push({ name: 'bili-user-orders' })"
            >
              <ReceiptText class="size-3.5" />
              我的订单
            </Button>
            <Button
              variant="outline"
              class="relative gap-1"
              @click="router.push({ name: 'bili-user-grants' })"
            >
              <Gift class="size-3.5" />
              待领取
              <Badge
                v-if="userUnclaimedGrantCount > 0"
                variant="destructive"
                size="xs"
                class="absolute -top-1.5 -right-1.5 min-w-4 font-mono tabular-nums"
              >
                {{ userUnclaimedGrantCount }}
              </Badge>
            </Button>
            <Button
              variant="ghost"
              class="gap-1"
              @click="refreshCurrentPoint"
            >
              <component
                :is="ArrowSync24Regular"
                class="size-3.5"
              />
              刷新积分
            </Button>
            <Button
              variant="ghost"
              class="gap-1"
              @click="gotoAuthPage"
            >
              <component
                :is="Person24Regular"
                class="size-3.5"
              />
              账号中心
            </Button>
          </div>
        </div>

        <div
          v-else-if="isAuthHydrating"
          class="flex items-center justify-between gap-3 py-0.5"
        >
          <div class="flex items-center gap-2.5">
            <Skeleton class="h-4 w-24" />
            <Skeleton class="h-4 w-20" />
          </div>
          <div class="flex items-center gap-1.5">
            <Skeleton class="h-7 w-16 rounded-md" />
            <Skeleton class="h-7 w-16 rounded-md" />
          </div>
        </div>

        <div
          v-else
          class="flex flex-wrap items-center justify-between gap-2.5"
        >
          <div class="flex items-center gap-2 min-w-0">
            <Badge
              variant="secondary"
              size="xs"
              class="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-0 shrink-0"
            >
              未认证
            </Badge>
            <span class="text-foreground">
              当前可自由浏览与筛选礼物，完成B站账号认证后即可查看积分并兑换。
            </span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <Button
              v-if="isCheckInRankingEnabled"
              variant="outline"
              class="gap-1"
              @click="openCheckInRanking"
            >
              <component
                :is="Trophy24Regular"
                class="size-3.5 text-amber-500"
              />
              签到榜
            </Button>
            <Button
              @click="$router.push({ name: 'bili-auth', query: { redirect: $route.fullPath } })"
            >
              立即认证
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- 移动端 / 窄屏顶部横向两级分类 Tab（仅配置了分类时显示） -->
    <PointGoodsCategoryNav
      v-if="hasCategories"
      v-model="selectedCategory"
      :tree="categoryTree"
      :counts="categoryCounts"
      variant="tabs"
      class="lg:hidden"
    />

    <!-- 主体区域：PC 左侧分类导航 + 右侧筛选与礼物网格 -->
    <div :class="hasCategories ? 'flex flex-col lg:flex-row lg:items-start gap-4 min-w-0' : 'min-w-0'">
      <!-- PC 左侧粘性分类栏 -->
      <aside
        v-if="hasCategories"
        class="hidden lg:block w-56 shrink-0 lg:sticky lg:top-4"
      >
        <PointGoodsCategoryNav
          v-model="selectedCategory"
          :tree="categoryTree"
          :counts="categoryCounts"
          variant="sidebar"
        />
      </aside>

      <!-- 右侧内容区 -->
      <div class="flex-1 min-w-0 space-y-3.5">
        <!-- 筛选与搜索工具栏（所有用户可用） -->
        <Card class="bg-card/95 border-border/80">
          <CardContent class="p-3.5 space-y-2.5 text-xs">
            <!-- 当前分类面包屑（选中非全部时显示） -->
            <div
              v-if="activeCategoryBreadcrumb.length > 0"
              class="flex-between gap-2 flex-wrap pb-2 border-b border-border/60"
            >
              <div class="flex items-center gap-1 text-xs min-w-0 flex-wrap">
                <button
                  type="button"
                  class="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  @click="selectedCategory = CATEGORY_FILTER_ALL"
                >
                  全部礼物
                </button>
                <template
                  v-for="(crumb, idx) in activeCategoryBreadcrumb"
                  :key="crumb.value"
                >
                  <ChevronRight class="size-3 text-muted-foreground/70 shrink-0" />
                  <button
                    type="button"
                    class="transition-colors cursor-pointer"
                    :class="
                      idx === activeCategoryBreadcrumb.length - 1
                        ? 'font-semibold text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    "
                    @click="selectedCategory = crumb.value"
                  >
                    {{ crumb.label }}
                  </button>
                </template>
              </div>
              <span class="text-[11px] text-muted-foreground font-mono tabular-nums shrink-0">
                共 {{ selectedItems.length }} 件
              </span>
            </div>

            <!-- 移动端精简行：搜索 + 筛选抽屉按钮 -->
            <div class="flex sm:hidden items-center gap-2">
              <div class="relative flex-1 min-w-0">
                <component
                  :is="Search24Regular"
                  class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  v-model="searchKeyword"
                  placeholder="搜索礼物名称或标签..."
                  class="pl-8 w-full"
                />
              </div>
              <Button
                variant="outline"
                class="relative gap-1.5 shrink-0"
                @click="showMobileFilterSheet = true"
              >
                <SlidersHorizontal class="size-3.5" />
                筛选
                <Badge
                  v-if="activeFilterCount > 0"
                  size="xs"
                  class="font-mono tabular-nums"
                >
                  {{ activeFilterCount }}
                </Badge>
              </Button>
            </div>

            <!-- 桌面端搜索、类型与排序主行 -->
            <div class="hidden sm:flex flex-wrap items-center justify-between gap-2.5">
              <div class="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                <div class="relative w-full sm:w-52">
                  <component
                    :is="Search24Regular"
                    class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    v-model="searchKeyword"
                    placeholder="搜索礼物名称、描述或标签..."
                    class="pl-8 w-full"
                  />
                </div>

                <!-- 实物 / 虚拟 / 服务类型筛选（超过 1 种类型时展示） -->
                <div
                  v-if="availableTypes.length > 1"
                  class="max-w-full overflow-x-auto no-scrollbar"
                >
                  <ToggleGroup
                    type="single"
                    :model-value="selectedType"
                    @update:model-value="(val) => (selectedType = (val as string) || 'all')"
                  >
                    <ToggleGroupItem value="all">全部类型</ToggleGroupItem>
                    <ToggleGroupItem
                      v-for="t in availableTypes"
                      :key="t.value"
                      :value="t.value"
                    >
                      {{ t.label }}
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>

                <Select v-model="sortOrder">
                  <SelectTrigger class="w-full sm:w-36">
                    <SelectValue placeholder="排序方式" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">默认排序</SelectItem>
                    <SelectItem value="price_asc">价格从低到高</SelectItem>
                    <SelectItem value="price_desc">价格从高到低</SelectItem>
                    <SelectItem value="name_asc">名称 A-Z</SelectItem>
                    <SelectItem value="recent">最近上架</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div class="flex items-center gap-3 flex-wrap">
                <label
                  v-if="useAuth.isAuthed"
                  class="flex items-center gap-1.5 cursor-pointer select-none"
                >
                  <Checkbox v-model:checked="onlyCanBuy" />
                  <span>仅看可兑换</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer select-none">
                  <Checkbox v-model:checked="onlyGuardFree" />
                  <span>舰长免费福利</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer select-none">
                  <Checkbox v-model:checked="ignoreGuard" />
                  <span>非等级专属</span>
                </label>

                <Button
                  v-if="hasActiveFilters"
                  variant="ghost"
                  size="xs"
                  class="gap-1 text-muted-foreground"
                  @click="clearFilters"
                >
                  <RotateCcw class="size-3" />
                  重置
                </Button>
              </div>
            </div>

            <!-- 辅助属性标签行（桌面端平铺，移动端收入筛选抽屉） -->
            <div
              v-if="tags.length > 0"
              class="hidden sm:flex items-center gap-2 flex-wrap pt-1.5 border-t border-border/50"
            >
              <span class="text-muted-foreground text-[11px] shrink-0">标签:</span>
              <ToggleGroup
                type="single"
                size="xs"
                :model-value="selectedTag"
                class="flex-wrap"
                @update:model-value="(v) => (selectedTag = (v as string) || undefined)"
              >
                <ToggleGroupItem
                  v-for="tag in tags"
                  :key="tag"
                  :value="tag"
                  class="rounded-full px-2.5"
                >
                  {{ tag }}
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </CardContent>
        </Card>

        <!-- 礼物列表区域 -->
        <MotionContentSwap
          :swap-key="goodsContentSwapKey"
          variant="fade"
          :duration="0.2"
          class="min-w-0"
        >
          <PageSkeleton
            v-if="isLoading"
            variant="goods"
            :count="8"
            :columns="hasCategories ? 3 : 4"
          />

          <Empty
            v-else-if="selectedItems.length === 0"
            :description="publicGoods.length === 0 ? '当前没有可展示的礼物' : '没有找到符合筛选条件的礼物'"
            class="py-12"
          >
            <Button
              v-if="publicGoods.length > 0 && hasActiveFilters"
              variant="outline"
              size="xs"
              class="mt-3"
              @click="clearFilters"
            >
              清空筛选条件
            </Button>
          </Empty>

          <!-- 礼物列表（默认浏览态按分类分段；排序/搜索/具体子类时自动平铺） -->
          <div
            v-else
            class="space-y-6"
          >
            <section
              v-for="section in displaySections"
              :key="section.key"
              class="space-y-3"
            >
              <div
                v-if="section.showHeader"
                v-reveal="'section'"
                class="flex items-center gap-2.5"
              >
                <div class="flex items-center gap-1.5 min-w-0">
                  <Folder class="size-3.5 text-primary shrink-0" />
                  <h3 class="text-sm font-semibold text-foreground truncate m-0">
                    {{ section.title }}
                  </h3>
                  <span class="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                    {{ section.items.length }}
                  </span>
                </div>
                <Separator class="flex-1 opacity-60" />
                <button
                  v-if="section.targetCategory"
                  type="button"
                  class="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-primary transition-colors shrink-0 cursor-pointer"
                  @click="selectedCategory = section.targetCategory"
                >
                  <span>只看此分类</span>
                  <ChevronRight class="size-3" />
                </button>
              </div>

              <div
                class="goods-grid grid grid-cols-1 sm:grid-cols-2 gap-4"
                :class="hasCategories ? 'xl:grid-cols-3 2xl:grid-cols-4' : 'lg:grid-cols-3 xl:grid-cols-4'"
              >
                <div
                  v-for="item in section.items"
                  :key="item.id"
                  v-reveal="'card'"
                  class="min-w-0"
                >
                  <PointGoodsItem
                    :goods="item"
                    :category-label="getCardCategoryBadge(item, section)"
                    :clickable="true"
                    class="goods-item-card h-full flex flex-col justify-between"
                    :class="{ 'opacity-75': !isGrantOnly(item) && useAuth.isAuthed && getTooltip(item) !== '开始兑换' }"
                    @select="onBuyClick"
                  >
                    <template #footer>
                      <div class="space-y-2 pt-2">
                        <div
                          v-if="item.hasPurchased || (!isGrantOnly(item) && !item.canPurchase)"
                          class="flex items-center gap-1 flex-wrap"
                        >
                          <Badge
                            v-if="item.hasPurchased"
                            variant="secondary"
                            size="xs"
                          >
                            {{ item.isAllowRebuy ? `已兑换 ${item.purchasedCount} 次` : '已兑换' }}
                          </Badge>
                          <Badge
                            v-if="!isGrantOnly(item) && !item.canPurchase && item.cannotPurchaseReason"
                            variant="destructive"
                            size="xs"
                          >
                            {{ item.cannotPurchaseReason }}
                          </Badge>
                        </div>

                        <div class="flex items-center gap-1.5">
                          <Button
                            class="flex-1"
                            :variant="isGrantOnly(item) ? 'outline' : item.isPinned ? 'default' : 'secondary'"
                            @click="onBuyClick(item)"
                          >
                            {{
                              isGrantOnly(item)
                                ? '查看详情'
                                : getTooltip(item) === '开始兑换'
                                  ? item.isPinned
                                    ? '立即兑换'
                                    : '兑换'
                                  : '查看详情'
                            }}
                          </Button>
                          <Button
                            v-if="canQuickAddToCart(item)"
                            variant="outline"
                            size="icon"
                            class="shrink-0"
                            aria-label="加入购物车"
                            @click.stop="quickAddToCart(item)"
                          >
                            <Plus class="size-4" />
                          </Button>
                        </div>
                      </div>
                    </template>
                  </PointGoodsItem>
                </div>
              </div>
            </section>
          </div>
        </MotionContentSwap>
      </div>
    </div>

    <!-- 兑换弹窗 -->
    <PointGoodsExchangeDialog
      v-model:show="showBuyModal"
      v-model:goods="currentGoods"
      :v-id="props.userInfo.id"
      :current-point="currentPoint"
      @success="onExchangeSuccess"
    />

    <PointCartSheet
      v-model:show="showCart"
      :v-id="props.userInfo.id"
      :current-point="currentPoint"
      :goods="publicGoods"
      @edit="((showCart = false), onBuyClick($event))"
      @success="onExchangeSuccess"
    />

    <PointOrderSuccessDialog
      v-model:show="showSuccess"
      :orders="successOrders"
    />

    <!-- 移动端筛选抽屉 -->
    <Sheet v-model:open="showMobileFilterSheet">
      <SheetContent class="w-full sm:max-w-sm flex flex-col p-4 gap-4">
        <SheetHeader class="pb-2 border-b border-border/60">
          <SheetTitle class="text-sm">筛选与排序</SheetTitle>
        </SheetHeader>
        <div class="flex-1 overflow-y-auto space-y-4 text-xs">
          <div
            v-if="availableTypes.length > 1"
            class="space-y-1.5"
          >
            <span class="font-medium text-foreground block">礼物类型</span>
            <ToggleGroup
              type="single"
              :model-value="selectedType"
              class="flex-wrap"
              @update:model-value="(val) => (selectedType = (val as string) || 'all')"
            >
              <ToggleGroupItem value="all">全部类型</ToggleGroupItem>
              <ToggleGroupItem
                v-for="t in availableTypes"
                :key="t.value"
                :value="t.value"
              >
                {{ t.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div class="space-y-1.5">
            <span class="font-medium text-foreground block">排序方式</span>
            <Select v-model="sortOrder">
              <SelectTrigger class="w-full">
                <SelectValue placeholder="排序方式" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">默认排序</SelectItem>
                <SelectItem value="price_asc">价格从低到高</SelectItem>
                <SelectItem value="price_desc">价格从高到低</SelectItem>
                <SelectItem value="name_asc">名称 A-Z</SelectItem>
                <SelectItem value="recent">最近上架</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="space-y-2">
            <span class="font-medium text-foreground block">条件筛选</span>
            <label
              v-if="useAuth.isAuthed"
              class="flex items-center gap-2 cursor-pointer"
            >
              <Checkbox v-model:checked="onlyCanBuy" />
              <span>仅看可兑换</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <Checkbox v-model:checked="onlyGuardFree" />
              <span>舰长免费福利</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <Checkbox v-model:checked="ignoreGuard" />
              <span>非等级专属</span>
            </label>
          </div>

          <div
            v-if="tags.length > 0"
            class="space-y-1.5"
          >
            <span class="font-medium text-foreground block">标签</span>
            <ToggleGroup
              type="single"
              size="xs"
              :model-value="selectedTag"
              class="flex-wrap"
              @update:model-value="(v) => (selectedTag = (v as string) || undefined)"
            >
              <ToggleGroupItem
                v-for="tag in tags"
                :key="tag"
                :value="tag"
                class="rounded-full px-2.5"
              >
                {{ tag }}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
        <SheetFooter class="pt-2 border-t border-border/60 flex-row justify-between gap-2">
          <Button
            variant="outline"
            @click="clearFilters"
          >
            重置
          </Button>
          <Button @click="showMobileFilterSheet = false">
            查看结果 ({{ selectedItems.length }})
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>

    <!-- 公开签到排行榜弹窗 -->
    <Dialog v-model:open="showCheckInRankingModal">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <div class="flex-between gap-2 pr-6">
            <DialogTitle class="text-sm font-semibold flex items-center gap-1.5">
              <component
                :is="Trophy24Regular"
                class="size-4 text-amber-500"
              />
              <span>直播间签到榜</span>
            </DialogTitle>
            <div class="flex items-center gap-1.5">
              <Button
                v-if="useAuth.isAuthed"
                size="xs"
                :variant="checkedInToday ? 'secondary' : 'default'"
                :disabled="checkedInToday || isCheckingIn"
                @click="handleQuickCheckIn"
              >
                {{ checkedInToday ? '今日已签' : '立即签到' }}
              </Button>
              <Button
                size="xs"
                variant="outline"
                @click="((showCheckInRankingModal = false), router.push({ name: 'user-checkin', params: { id: props.userInfo.name } }))"
              >
                完整签到页
              </Button>
            </div>
          </div>
        </DialogHeader>
        <MotionContentSwap
          :swap-key="rankingContentSwapKey"
          variant="fade"
          :duration="0.2"
          class="min-w-0"
        >
          <PageSkeleton
            v-if="isLoadingRanking"
            variant="table"
            :count="6"
          />
          <Empty
            v-else-if="checkInRankingList.length === 0"
            description="暂无签到排行数据"
            class="py-8"
          />
          <div
            v-else
            class="max-h-96 overflow-y-auto divide-y divide-border/60 scrollbar-thin text-xs"
          >
            <div
              v-for="(item, idx) in checkInRankingList.slice(0, 50)"
              :key="`${item.ouId ?? item.name}-${idx}`"
              v-reveal="'row'"
              class="flex-between py-2 px-1"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <Badge
                  :variant="idx < 3 ? 'warning' : 'outline'"
                  size="xs"
                  class="w-7 justify-center font-mono shrink-0"
                >
                  {{ idx + 1 }}
                </Badge>
                <span class="font-medium text-foreground truncate">{{ item.name }}</span>
              </div>
              <div class="flex items-center gap-3 shrink-0 font-mono text-muted-foreground">
                <span class="text-primary font-semibold">连签 {{ item.consecutiveDays }} 天</span>
                <span>累计 {{ item.totalCheckInCount }} 次</span>
              </div>
            </div>
          </div>
        </MotionContentSwap>
      </DialogContent>
    </Dialog>

    <PointRedeemCodeDialog
      v-model:open="showRedeemDialog"
      :expected-owner-id="props.userInfo.id"
      :expected-owner-name="props.userInfo.name"
      :initial-code="pendingRedeemCode"
      @redeemed="onRedeemCodeSuccess"
    />
  </div>
</template>
