import { expect, test } from 'vitest'
import { parseHash } from './route.js'

test.each([
  ['', '', ''],
  ['#targets', 'targets', ''],
  ['#targets/m1', 'targets', 'm1'],
  ['#targets/sh2-274', 'targets', 'sh2-274'],
  ['#targets/', 'targets', ''],
  ['#targets/a/b', 'targets', 'a/b'],
])('reads %j as screen %j and id %j', (hash, screen, id) => {
  expect(parseHash(hash)).toEqual({ screen, id })
})
