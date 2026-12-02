import { Empty, Spin, cn } from '@vtsuru/ui'
import type { ECharts, EChartsCoreOption } from 'echarts'
import { useEffect, useRef, useState } from 'react'

export interface EChartBoxProps {
  option: EChartsCoreOption | null
  heightClassName?: string
  className?: string
  isLoading?: boolean
  emptyText?: string
  onChartReady?: (chart: ECharts) => void
}

/**
 * 响应式 ECharts 容器：按需动态加载 echarts，自动处理 ResizeObserver 与卸载清理。
 */
export function EChartBox({
  option,
  heightClassName = 'h-72',
  className,
  isLoading = false,
  emptyText = '暂无图表数据',
  onChartReady,
}: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<ECharts | null>(null)
  const latestOptionRef = useRef<EChartsCoreOption | null>(option)
  const onReadyRef = useRef(onChartReady)
  const [chartReady, setChartReady] = useState(false)

  useEffect(() => {
    latestOptionRef.current = option
  }, [option])

  useEffect(() => {
    onReadyRef.current = onChartReady
  }, [onChartReady])

  const hasOption = Boolean(option)

  useEffect(() => {
    const el = containerRef.current
    if (!el || !hasOption) return

    let disposed = false
    let observer: ResizeObserver | null = null

    void import('echarts').then((echarts) => {
      if (disposed || !containerRef.current) return
      const existing = echarts.getInstanceByDom(containerRef.current)
      const instance = existing ?? echarts.init(containerRef.current)
      chartRef.current = instance
      if (latestOptionRef.current) {
        instance.setOption(latestOptionRef.current, { notMerge: true, lazyUpdate: true })
      }
      setChartReady(true)
      onReadyRef.current?.(instance)

      observer = new ResizeObserver(() => {
        instance.resize()
      })
      observer.observe(containerRef.current)
    })

    return () => {
      disposed = true
      observer?.disconnect()
      if (chartRef.current && !chartRef.current.isDisposed()) {
        chartRef.current.dispose()
      }
      chartRef.current = null
      setChartReady(false)
    }
  }, [hasOption])

  useEffect(() => {
    if (!chartReady || !chartRef.current || chartRef.current.isDisposed() || !option) return
    chartRef.current.setOption(option, { notMerge: true, lazyUpdate: true })
  }, [chartReady, option])

  return (
    <div className={cn('relative w-full', heightClassName, className)}>
      {hasOption ? (
        <div
          ref={containerRef}
          className="h-full w-full"
        />
      ) : (
        <div className="flex-center h-full w-full">
          <Empty description={emptyText} />
        </div>
      )}
      {isLoading ? (
        <div className="flex-center absolute inset-0 rounded-lg bg-background/60 backdrop-blur-[1px]">
          <Spin />
        </div>
      ) : null}
    </div>
  )
}
