import { Badge, OverlaySurface } from '@vtsuru/ui/lite'
import { AlertCircle, Play } from 'lucide-react'

export interface ObsMissingParamProps {
  moduleName: string
  requiredParams: readonly string[]
  exampleQuery?: string
  demoHref?: string
}

export function ObsMissingParam({
  moduleName,
  requiredParams,
  exampleQuery,
  demoHref,
}: ObsMissingParamProps) {
  return (
    <div className="flex h-full w-full items-center justify-center p-4">
      <OverlaySurface
        overlayStyle="classic"
        padding="md"
        className="w-full max-w-md space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <AlertCircle className="size-4 shrink-0 text-amber-400" />
          <span>{moduleName} 缺少必要参数</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-300">
          <span>请提供 URL 参数：</span>
          {requiredParams.map((key) => (
            <Badge
              key={key}
              variant="secondary"
              className="font-mono text-[11px]"
            >
              {key}
            </Badge>
          ))}
        </div>
        {exampleQuery ? (
          <code className="block truncate rounded-md border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[11px] text-sky-300">
            {exampleQuery}
          </code>
        ) : null}
        {demoHref ? (
          <div className="pt-0.5">
            <a
              href={demoHref}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 no-underline transition-colors hover:bg-sky-500/25"
            >
              <Play className="size-3.5" />
              <span>打开演示模式</span>
            </a>
          </div>
        ) : null}
      </OverlaySurface>
    </div>
  )
}
