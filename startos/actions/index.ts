import { sdk } from '../sdk'
import { mediaSources } from './mediaSources'
import { plugins } from './plugins'
import { resetPassword } from './resetPassword'

export const actions = sdk.Actions.of()
  .addAction(mediaSources)
  .addAction(plugins)
  .addAction(resetPassword)
