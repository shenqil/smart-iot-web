import { beforeEach, describe, expect, it } from 'vitest'
import { useSession } from './session'
import { DEFAULT_FRONTEND_CONFIG, hasMapSources, parseFrontendConfig, useSysConfig } from './sysConfig'

describe('parseFrontendConfig', () => {
  it('正常解析 map.tiandituKey 与默认层级，去掉首尾空白', () => {
    expect(parseFrontendConfig('{"map":{"tiandituKey":" abc ","defaultLayer":"vec","maxZoom":20},"other":1}')).toEqual({
      map: {
        tiandituKey: 'abc',
        defaultLayer: 'vec',
        maxZoom: 20,
      },
    })
  })

  it('解析可选自定义高清影像与矢量瓦片源，忽略空地址与越界层级', () => {
    const parsed = parseFrontendConfig(
      JSON.stringify({
        map: {
          tiandituKey: '',
          defaultLayer: 'img',
          maxZoom: 22,
          imagery: {
            tiles: [' https://tiles.example.com/{z}/{x}/{y}.webp ', ''],
            maxZoom: 20,
            labelTiles: ['https://labels.example.com/{z}/{x}/{y}.png'],
          },
          vector: {
            tiles: ['https://vec.example.com/{z}/{x}/{y}.png'],
            maxZoom: 99,
          },
        },
      }),
    )
    expect(parsed).toEqual({
      map: {
        tiandituKey: '',
        defaultLayer: 'img',
        maxZoom: 22,
        imagery: {
          tiles: ['https://tiles.example.com/{z}/{x}/{y}.webp'],
          maxZoom: 20,
          labelTiles: ['https://labels.example.com/{z}/{x}/{y}.png'],
        },
        vector: {
          tiles: ['https://vec.example.com/{z}/{x}/{y}.png'],
        },
      },
    })
    expect(hasMapSources(parsed.map)).toBe(true)
  })

  it('未配置任何瓦片源和天地图 Key 时 hasMapSources 返回 false', () => {
    expect(hasMapSources(DEFAULT_FRONTEND_CONFIG.map)).toBe(false)
    expect(hasMapSources({ ...DEFAULT_FRONTEND_CONFIG.map, tiandituKey: 'k' })).toBe(true)
  })

  it('非法 JSON、空值、旧结构或字段类型不对时回退默认值', () => {
    for (const raw of [
      null,
      undefined,
      '',
      'not json {',
      '[]',
      '1',
      '{"tianditu":{"browserKey":"legacy"}}',
      '{"map":"x"}',
      '{"map":{"tiandituKey":123,"maxZoom":99}}',
    ]) {
      expect(parseFrontendConfig(raw)).toEqual(DEFAULT_FRONTEND_CONFIG)
    }
  })
})

describe('useSysConfig', () => {
  beforeEach(() => {
    useSession.getState().clear()
    useSysConfig.getState().clear()
  })

  it('令牌变化时清空', () => {
    useSession.getState().setSession('t1', '2999-01-01T00:00:00Z')
    useSysConfig.getState().setFrontend('t1', '{"map":{"tiandituKey":"k"}}')
    expect(useSysConfig.getState()).toMatchObject({ status: 'ready', token: 't1' })
    expect(useSysConfig.getState().frontend.map.tiandituKey).toBe('k')

    useSession.getState().clear()
    expect(useSysConfig.getState()).toMatchObject({ status: 'idle', token: null, frontend: DEFAULT_FRONTEND_CONFIG })
  })
})
