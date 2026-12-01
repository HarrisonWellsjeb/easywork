/** @easywork/shared — easywork 共享库（路径约定 + token 文件读写原语）。 */
export { easyworkHome, userTokenFile, legacyUserTokenFile } from './paths'
export { readUserTokenFile, writeUserTokenFile, updateTokenSection } from './tokenFile'
