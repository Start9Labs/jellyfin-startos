import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

export const networkXmlSubpath = 'config/network.xml'

// StartOS's container bridge (lxcbr0): the reverse proxy and other services connect from it.
const bridgeExclusions = ['!10.0.3.0/24', '!fd00:3::/64']

const knownProxiesSchema = z.looseObject({
  string: z.literal('10.0.3.1').array().catch(['10.0.3.1']),
})

const localNetworkSubnetsSchema = z.looseObject({
  string: z
    .array(z.string())
    .catch([])
    .transform((subnets) => [
      ...subnets.filter((s) => !bridgeExclusions.includes(s)),
      ...bridgeExclusions,
    ]),
})

const networkConfigSchema = z.looseObject({
  KnownProxies: knownProxiesSchema.catch(() => knownProxiesSchema.parse({})),
  LocalNetworkSubnets: localNetworkSubnetsSchema.catch(() =>
    localNetworkSubnetsSchema.parse({}),
  ),
})

const shape = z.looseObject({
  NetworkConfiguration: networkConfigSchema.catch(() =>
    networkConfigSchema.parse({}),
  ),
})

export const networkXml = FileHelper.xml(
  {
    base: sdk.volumes.config,
    subpath: networkXmlSubpath,
  },
  shape,
  {
    parser: {
      isArray: (name) => name === 'string',
      ignoreDeclaration: true,
    },
  },
)
