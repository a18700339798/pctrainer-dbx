// Node 与 DBX 的时钟和会话标识适配。@author zz
const { Engine: SharedEngine } = require('./core/engine');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');

/** @author zz */
class Engine extends SharedEngine {
  constructor(checkpoint = null) {
    super(checkpoint, () => performance.now(), randomUUID);
  }
}
module.exports = { Engine };
