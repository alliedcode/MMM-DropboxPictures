const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const defaultOptions = {
  fileSizeMinMax: [0, 1000000],
  clientModifiedTimeMinMax: ['1980-01-01', '2100-12-31'],
  serverModifiedTimeMinMax: ['1980-01-01', '2100-12-31'],
  fileExtensions: ['jpg'],
  fileNames: [],
  maxImages: 3000,
}

const scanned = [
  { name: 'c.jpg', size: 100, client_modified: '2024-01-03', server_modified: '2024-01-03' },
  { name: 'a.jpg', size: 100, client_modified: '2024-01-01', server_modified: '2024-01-01' },
  { name: 'b.jpg', size: 100, client_modified: '2024-01-02', server_modified: '2024-01-02' },
]

describe('ImageList', () => {
  it('uses Fisher-Yates shuffle for random ordering without Array.sort', async () => {
    const { ImageList } = await import('../library.mjs')
    const list = new ImageList({ ...defaultOptions, sort: 'random' })
    const originalSort = Array.prototype.sort
    let sortCalls = 0

    Array.prototype.sort = function (...args) {
      sortCalls += 1
      return originalSort.apply(this, args)
    }

    try {
      list.loadScanned(scanned.map((item) => ({ ...item })))
    } finally {
      Array.prototype.sort = originalSort
    }

    assert.equal(sortCalls, 0)
    assert.deepEqual(
      list.getList().map((item) => item.name).sort(),
      ['a.jpg', 'b.jpg', 'c.jpg'],
    )
  })

  it('keeps deterministic sort options working', async () => {
    const { ImageList } = await import('../library.mjs')
    const list = new ImageList({ ...defaultOptions, sort: 'filenameASC' })

    list.loadScanned(scanned.map((item) => ({ ...item })))

    assert.deepEqual(
      list.getList().map((item) => item.name),
      ['a.jpg', 'b.jpg', 'c.jpg'],
    )
  })
})
