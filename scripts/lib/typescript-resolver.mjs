import { registerHooks } from 'node:module'

const isRelativeJavaScript = (specifier) => specifier.startsWith('.') && specifier.endsWith('.js')

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (error) {
      const mayBeTypeScript = error.code === 'ERR_MODULE_NOT_FOUND' && isRelativeJavaScript(specifier)
      if (!mayBeTypeScript) throw error
      const typeScriptSpecifier = specifier.replace(/\.js$/, '.ts')
      return nextResolve(typeScriptSpecifier, context)
    }
  }
})
