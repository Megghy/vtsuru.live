import { Card, CardContent, CardHeader, CardTitle } from '@vtsuru/ui'

const instructions = [
  {
    title: 'VTube Studio',
    steps: [
      '在 VTube Studio 的摄像头设置中启用 Spout2。安装 OBS Spout2 插件，在 OBS 添加「Spout2 捕获」并选择模型输出。',
      '也可以在 VTube Studio 的色彩选取器中开启「OBS 透明捕获」，在 OBS 用「游戏捕获」选择 VTube Studio 窗口，并启用「允许透明度」。',
      '在场景编辑器中添加「OBS 原生源占位」，选择 VTube Studio 类型并填写 OBS 来源名称。桌面客户端连上 VTube Studio 后，可为切场配置预设、表情或热键。',
    ],
  },
  {
    title: 'Warudo、VSeeFace、VNyan、PrprLive 与 Animaze',
    steps: [
      '在模型软件中开启 Spout2，并在 OBS 添加「Spout2 捕获」。也可以用支持透明度的游戏捕获。',
      '在场景编辑器中添加「OBS 原生源占位」，选择其他模型类型并绑定该 OBS 来源。',
    ],
  },
  {
    title: 'Veadotube 与 PNGTuber Plus',
    steps: [
      '在 OBS 添加窗口或游戏捕获。使用绿幕时，在来源的滤镜中添加「色度键」。',
      '使用站内 PNGTuber 时，在场景编辑器中通过「互动小组件」添加立绘。',
    ],
  },
  {
    title: '双机推流与连麦嘉宾',
    steps: [
      '在推流机的 OBS 添加 NDI、VDO.Ninja 浏览器源或视频采集设备。',
      '在场景编辑器中添加「OBS 原生源占位」并绑定该来源。多个本地来源可分别放在背景和前景之间。',
    ],
  },
]

export function ObsModelCaptureGuide() {
  return (
    <div className="space-y-3">
      {instructions.map(({ title, steps }) => (
        <Card
          key={title}
          size="sm"
        >
          <CardHeader>
            <CardTitle>{title}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-1 pl-4 text-sm text-muted-foreground">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
