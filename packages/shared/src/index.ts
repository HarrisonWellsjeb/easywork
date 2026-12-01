/** @easywork/shared — easywork 共享库（路径约定 + token 文件 + 应用鉴权配置）。 */
export { easyworkHome, userTokenFile, legacyUserTokenFile } from './paths'
export { readUserTokenFile, writeUserTokenFile, updateTokenSection } from './tokenFile'
export {
  appConfigFile,
  readAppConfig,
  requireAppConfig,
  sectionString,
  APP_CONFIG_GUIDE,
  type EasyworkAppConfig,
} from './appConfig'
