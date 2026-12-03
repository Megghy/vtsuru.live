import { Card, CardContent, CardHeader, CardTitle } from '@vtsuru/ui/lite'
import { Button, Slider } from '@vtsuru/ui/obs-diagnostics'

interface Props {
  mock: boolean
  count: number
  gap: number
  scale: number
  onToggle: () => void
  onCycle: () => void
  onAdd: () => void
  onGapChange: (value: number) => void
  onScaleChange: (value: number) => void
  onClose: () => void
}

export default function PngtuberCollabDebug({
  mock,
  count,
  gap,
  scale,
  onToggle,
  onCycle,
  onAdd,
  onGapChange,
  onScaleChange,
  onClose,
}: Props) {
  return (
    <Card className="fixed right-3 bottom-3 z-50 w-[min(320px,calc(100vw-24px))] gap-3 shadow-xl">
      <CardHeader className="flex-between">
        <CardTitle>组队画面调试 · {count} 人</CardTitle>
        <Button
          variant="ghost"
          onClick={onClose}
        >
          关闭
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={onToggle}
          >
            {mock ? '退出模拟' : '开启 3 人模拟'}
          </Button>
          {mock && (
            <>
              <Button
                variant="outline"
                onClick={onCycle}
              >
                轮流发言
              </Button>
              <Button
                variant="outline"
                onClick={onAdd}
              >
                添加队友
              </Button>
            </>
          )}
        </div>
        <div className="space-y-2">
          <div className="flex-between">
            <span>间距</span>
            <span>{gap}px</span>
          </div>
          <Slider
            min={0}
            max={200}
            step={4}
            value={[gap]}
            getAriaLabel={() => '间距'}
            onValueChange={(value) => onGapChange(typeof value === 'number' ? value : value[0]!)}
          />
        </div>
        <div className="space-y-2">
          <div className="flex-between">
            <span>大小</span>
            <span>{Math.round(scale * 100)}%</span>
          </div>
          <Slider
            min={0.4}
            max={2}
            step={0.05}
            value={[scale]}
            getAriaLabel={() => '大小'}
            onValueChange={(value) => onScaleChange(typeof value === 'number' ? value : value[0]!)}
          />
        </div>
      </CardContent>
    </Card>
  )
}
