import { SongPlatform } from '@vtsuru/api/generated'
import type { RpcLocalFileEntry } from '@vtsuru/platform/rpc'
import {
  Badge,
  Button,
  Empty,
  FormField,
  Input,
  PageHeader,
  QrCodeCanvas,
  SettingRow,
  StatusBadge,
  Switch,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { FolderPlus, LibraryBig, QrCode, Search, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { SectionCard } from '../components/SectionCard'
import { useDesktopMusicLibraryMutation } from '../components/useDesktopMusicLibraryMutation'
import {
  getAuthorizedDirsForScope,
  pickAndAuthorizeDirForScope,
  removeAuthorizedDirForScope,
  scanAuthorizedDirsForScope,
} from '../rpc/internalActionRegistry'
import { reportMusicError } from '../stores/musicPlayerStore'
import { useMusicBridgeStore, type NeteaseSearchResult } from '../stores/speechAndMediaStore'
import { MusicPlayerSection, MusicTrackRow } from './MusicPlayerSection'
import { SiteMusicLibrarySection } from './SiteMusicLibrarySection'

export function ClientMusicRequestPage() {
  const library = useDesktopMusicLibraryMutation()
  const netease = useMusicBridgeStore((s) => s.netease)
  const checkingNetease = useMusicBridgeStore((s) => s.checkingNetease)
  const nowPlayingEnabled = useMusicBridgeStore((s) => s.nowPlayingEnabled)
  const nowPlayingPath = useMusicBridgeStore((s) => s.nowPlayingPath)
  const nowPlayingTemplate = useMusicBridgeStore((s) => s.nowPlayingTemplate)
  const lastNowPlayingText = useMusicBridgeStore((s) => s.lastNowPlayingText)
  const refreshNeteaseStatus = useMusicBridgeStore((s) => s.refreshNeteaseStatus)
  const createNeteaseQr = useMusicBridgeStore((s) => s.createNeteaseQr)
  const checkNeteaseQr = useMusicBridgeStore((s) => s.checkNeteaseQr)
  const importNeteaseCookie = useMusicBridgeStore((s) => s.importNeteaseCookie)
  const logoutNetease = useMusicBridgeStore((s) => s.logoutNetease)
  const searchNetease = useMusicBridgeStore((s) => s.searchNetease)
  const updateNowPlayingConfig = useMusicBridgeStore((s) => s.updateNowPlayingConfig)

  const [musicDirs, setMusicDirs] = useState<string[]>([])
  const [localFiles, setLocalFiles] = useState<RpcLocalFileEntry[]>([])
  const [qrState, setQrState] = useState<{ key: string; qrUrl: string } | null>(null)
  const [cookieInput, setCookieInput] = useState('')
  const [searchKw, setSearchKw] = useState('')
  const [songs, setSongs] = useState<NeteaseSearchResult[]>([])
  const localSearchId = useId()
  const nowPlayingPathId = useId()
  const nowPlayingTemplateId = useId()
  const [localQuery, setLocalQuery] = useState('')
  const [localLimit, setLocalLimit] = useState(50)
  const matchingLocalFiles = localFiles.filter((file) =>
    file.fileName.toLowerCase().includes(localQuery.trim().toLowerCase()),
  )

  const reloadLocalLibrary = async () => {
    const dirs = await getAuthorizedDirsForScope('music')
    setMusicDirs(dirs)
    const files = await scanAuthorizedDirsForScope('music')
    setLocalFiles(files)
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshNeteaseStatus()
      void reloadLocalLibrary()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshNeteaseStatus])

  const handleSearch = async () => {
    if (!searchKw.trim()) return
    const list = await searchNetease(searchKw.trim())
    setSongs(list)
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="点歌与媒体桥接"
        description="管理待播队列，播放站内曲库、网易云音乐和授权的本地曲目"
      />

      <MusicPlayerSection />
      <SiteMusicLibrarySection />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="网易云音乐"
          actions={
            <StatusBadge tone={netease.loggedIn ? 'success' : 'neutral'}>
              {netease.loggedIn
                ? `${netease.nickname || '已登录'}${netease.hasVip ? ' (VIP)' : ''}`
                : '未登录'}
            </StatusBadge>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="xs"
                variant="outline"
                disabled={checkingNetease}
                onClick={() => void refreshNeteaseStatus()}
              >
                刷新状态
              </Button>
              <Button
                size="xs"
                onClick={() =>
                  void createNeteaseQr()
                    .then((res) => {
                      if (!res) {
                        toast.warning('请在 Tauri 桌面客户端内扫码')
                        return
                      }
                      setQrState(res)
                    })
                    .catch(reportMusicError)
                }
              >
                <QrCode className="size-3.5 mr-1" />
                扫码登录
              </Button>
              {netease.loggedIn && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => void logoutNetease().catch(reportMusicError)}
                >
                  退出登录
                </Button>
              )}
            </div>

            {qrState && (
              <div className="flex items-center gap-3 rounded border border-border p-3 bg-muted/20">
                <QrCodeCanvas
                  value={qrState.qrUrl}
                  size={112}
                />
                <div className="flex flex-col gap-2 text-xs">
                  <span>使用网易云音乐 App 扫码确认登录</span>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() =>
                      void checkNeteaseQr(qrState.key)
                        .then((r) => {
                          toast.info(r.message)
                          if (r.code === 803 || r.code === 800) setQrState(null)
                        })
                        .catch(reportMusicError)
                    }
                  >
                    检查扫码状态
                  </Button>
                </div>
              </div>
            )}

            <FormField label="或手动导入网易云 Cookie (MUSIC_U)">
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={cookieInput}
                  placeholder="MUSIC_U=..."
                  onChange={(e) => setCookieInput(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void importNeteaseCookie(cookieInput)
                      .then(() => {
                        setCookieInput('')
                        toast.success('Cookie 已导入')
                      })
                      .catch(reportMusicError)
                  }
                >
                  导入
                </Button>
              </div>
            </FormField>

            <div className="flex gap-2 pt-1">
              <Input
                value={searchKw}
                placeholder="输入歌名或歌手试搜"
                onChange={(e) => setSearchKw(e.target.value)}
              />
              <Button
                size="sm"
                onClick={() => void handleSearch().catch(reportMusicError)}
              >
                <Search className="size-3.5 mr-1" />
                搜索
              </Button>
            </div>

            {songs.length > 0 && (
              <ul
                className="flex max-h-72 flex-col gap-1.5 overflow-y-auto"
                aria-label="网易云搜索结果"
              >
                {songs.map((song) => (
                  <MusicTrackRow
                    key={song.id}
                    track={{
                      source: 'netease',
                      songId: song.id,
                      title: song.name,
                      artist: song.artist,
                    }}
                    action={
                      library.enabled && (
                        <Button
                          variant="ghost"
                          aria-label={`收录 ${song.name}`}
                          disabled={library.isPending}
                          onClick={() =>
                            library.mutate({
                              action: 'add',
                              songs: [
                                {
                                  id: song.id,
                                  name: song.name,
                                  author: song.artist ? song.artist.split(' / ') : [],
                                  from: SongPlatform.Netease,
                                },
                              ],
                            })
                          }
                        >
                          <LibraryBig /> 收录
                        </Button>
                      )
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        </SectionCard>

        <div className="flex flex-col gap-4">
          <SectionCard
            title="OBS 正在播放文本同步 (now_playing.txt)"
            description="在 OBS 添加「文本 (GDI+)」并勾选从文件读取以显示当前曲目"
          >
            <div className="flex flex-col gap-3">
              <SettingRow title="启用实时写入">
                <Switch
                  checked={nowPlayingEnabled}
                  onCheckedChange={(v) =>
                    void updateNowPlayingConfig({ enabled: v }).catch(reportMusicError)
                  }
                />
              </SettingRow>
              <form
                key={JSON.stringify([nowPlayingPath, nowPlayingTemplate])}
                className="flex flex-col items-start gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  const form = new FormData(event.currentTarget)
                  void updateNowPlayingConfig({
                    path: String(form.get('path')),
                    template: String(form.get('template')),
                  }).catch(reportMusicError)
                }}
              >
                <FormField
                  htmlFor={nowPlayingPathId}
                  label="输出文件路径"
                  className="w-full"
                >
                  <Input
                    id={nowPlayingPathId}
                    name="path"
                    defaultValue={nowPlayingPath}
                    placeholder="例如: C:\Stream\now_playing.txt"
                  />
                </FormField>
                <FormField
                  htmlFor={nowPlayingTemplateId}
                  label="显示模板"
                  className="w-full"
                >
                  <Textarea
                    rows={2}
                    id={nowPlayingTemplateId}
                    name="template"
                    defaultValue={nowPlayingTemplate}
                  />
                </FormField>
                <Button
                  type="submit"
                  variant="outline"
                >
                  保存文本设置
                </Button>
              </form>
              {lastNowPlayingText && (
                <div className="text-xs text-muted-foreground">
                  最近写入内容：<Badge variant="outline">{lastNowPlayingText}</Badge>
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            title="本地授权曲库目录"
            actions={
              <Button
                size="xs"
                onClick={() =>
                  void pickAndAuthorizeDirForScope('music').then((p) => {
                    if (p) void reloadLocalLibrary()
                  })
                }
              >
                <FolderPlus className="size-3.5 mr-1" />
                授权目录
              </Button>
            }
          >
            {musicDirs.length === 0 ? (
              <Empty description="尚未授权本地音频文件夹" />
            ) : (
              <div className="flex flex-col gap-2">
                {musicDirs.map((dir) => (
                  <div
                    key={dir}
                    className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-mono truncate">{dir}</span>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      onClick={() =>
                        void removeAuthorizedDirForScope(dir, 'music').then(reloadLocalLibrary)
                      }
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
                <FormField
                  htmlFor={localSearchId}
                  label={`本地曲库 (${localFiles.length})`}
                >
                  <Input
                    value={localQuery}
                    id={localSearchId}
                    placeholder="搜索文件名"
                    onChange={(event) => {
                      setLocalQuery(event.target.value)
                      setLocalLimit(50)
                    }}
                  />
                </FormField>
                {matchingLocalFiles.length ? (
                  <ul
                    className="flex max-h-72 flex-col gap-1.5 overflow-y-auto"
                    aria-label="本地曲库"
                  >
                    {matchingLocalFiles.slice(0, localLimit).map((file) => (
                      <MusicTrackRow
                        key={file.fileId}
                        track={{ source: 'local', file, title: file.fileName }}
                      />
                    ))}
                    {matchingLocalFiles.length > localLimit && (
                      <li>
                        <Button
                          variant="outline"
                          onClick={() => setLocalLimit(localLimit + 50)}
                        >
                          加载更多曲目
                        </Button>
                      </li>
                    )}
                  </ul>
                ) : (
                  <Empty description={localQuery ? '未找到匹配的曲目' : '目录中没有可播放的音频'} />
                )}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
