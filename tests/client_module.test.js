const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { describe, it } = require('node:test')

function loadModuleDefinition() {
  const source = fs.readFileSync(path.resolve(__dirname, '../MMM-DropboxPictures.js'), 'utf8')
  let definition

  vm.runInNewContext(source, {
    Module: {
      register(name, moduleDefinition) {
        definition = moduleDefinition
      },
    },
    console,
    config: { language: 'en-US' },
    Intl,
  })

  return definition
}

function createModuleState(options = {}) {
  const definition = loadModuleDefinition()
  const sent = []
  const callbacks = []
  const timer = {
    stopCalled: false,
    delay: null,
    callback: null,
    stop() {
      this.stopCalled = true
    },
    start(callback, delay) {
      this.callback = callback
      this.delay = delay
    },
  }

  return {
    ...definition,
    activeConfig: {
      serveFailureLimit: 5,
      serveFailureRetryDelay: 60000,
      ...options,
    },
    errors: 0,
    recovering: false,
    timer,
    log: () => {},
    sent,
    callbacks,
    sendSocketNotification(name, payload) {
      sent.push({ name, payload })
    },
    images: {
      callback(name, payload) {
        callbacks.push({ name, payload })
      },
      getLength() {
        return 2
      },
      activate(step) {
        return { name: `next-${step}.jpg` }
      },
      getOptions() {
        return { sort: 'random' }
      },
    },
  }
}

describe('MMM-DropboxPictures client module', () => {
  it('normalizes transitionEffect to supported class suffixes', () => {
    const module = createModuleState()

    assert.equal(module.regularizeConfig({ transitionEffect: 'fade' }).transitionEffect, 'fade')
    assert.equal(module.regularizeConfig({ transitionEffect: 'unexpected' }).transitionEffect, 'default')
  })

  it('requests the next image while under the serve failure limit', () => {
    const module = createModuleState()

    module.handleServeError({ name: 'broken.jpg' }, new Error('failed'))

    assert.equal(module.errors, 1)
    assert.equal(module.sent.length, 1)
    assert.equal(module.sent[0].name, 'SERVE')
    assert.equal(module.sent[0].payload.item.name, 'next-1.jpg')
    assert.equal(module.callbacks[0].name, 'serveFailed')
  })

  it('schedules a delayed rescan instead of stopping after repeated serve failures', () => {
    const module = createModuleState({
      serveFailureLimit: 1,
      serveFailureRetryDelay: 1234,
    })
    let preparedConfig = null
    module.prepare = (config) => {
      preparedConfig = config
    }

    module.handleServeError({ name: 'broken.jpg' }, new Error('failed once'))
    module.handleServeError({ name: 'broken-again.jpg' }, new Error('failed twice'))

    assert.equal(module.errors, 2)
    assert.equal(module.recovering, true)
    assert.equal(module.sent.length, 1)
    assert.equal(module.timer.stopCalled, true)
    assert.equal(module.timer.delay, 1234)
    assert.equal(module.callbacks.at(-1).name, 'serveRetryScheduled')

    module.timer.callback()

    assert.equal(preparedConfig.serveFailureRetryDelay, 1234)
  })
})
