import { slidewareConfig } from '../../packages/slideware/vite'

import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export default slidewareConfig(dirname(fileURLToPath(import.meta.url)))
