import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, statfs, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

export type FS = {
    read(file: string): string | null | Promise<string | null>
    write(file: string, content: string): void | Promise<void>
    mkdir(path: string): void | Promise<void>
    exists(path: string): boolean | Promise<boolean>
    unlink(path: string): boolean | Promise<boolean>
}

async function handleEnoent<T>(func: () => Promise<T>, defRet: T) {
    try {
        return await func()
    } catch (err: any) {
        if (err.code !== 'ENOENT') {
            throw err
        }
        return defRet
    }
}

// Windows refuses to replace a file that another process has open
const lockedCodes = ['EPERM', 'EACCES', 'EBUSY']
const renameRetryDelays = [10, 20, 50, 100, 200, 400]

const isLocked = (err: any) => lockedCodes.includes(err.code)

async function renameWithRetry(from: string, to: string) {
    for (const delay of renameRetryDelays) {
        try {
            return await rename(from, to)
        } catch (err) {
            if (!isLocked(err)) {
                throw err
            }
        }
        await sleep(delay)
    }
    await rename(from, to)
}

async function replaceFile(file: string, content: string) {
    const tmpFname = `${file}.${randomBytes(6).toString('hex')}`
    try {
        await writeFile(tmpFname, content)
        await renameWithRetry(tmpFname, file)
    } catch (err: any) {
        await rm(tmpFname, { force: true }).catch(() => {})
        if (!isLocked(err)) {
            throw err
        }
        // not atomic, but it can succeed where the rename cannot
        await writeFile(file, content)
    }
}

type QueuedWrite = { content: string; done: Promise<void> }

const activeWrites = new Map<string, Promise<void>>()
const queuedWrites = new Map<string, QueuedWrite>()

/** One write at a time per file. Writes that arrive during it become one write of the latest content. */
function writeQueued(file: string, content: string): Promise<void> {
    const path = resolve(file)
    const waiting = queuedWrites.get(path)
    if (waiting) {
        waiting.content = content
        return waiting.done
    }
    const run = async () => {
        await activeWrites.get(path)?.catch(() => {}) // reported to its own callers
        queuedWrites.delete(path)
        const active = replaceFile(path, queued.content)
        activeWrites.set(path, active)
        try {
            await active
        } catch (err: any) {
            throw new Error(`Could not write ${file}: ${err.message}`, { cause: err })
        } finally {
            if (activeWrites.get(path) === active) {
                activeWrites.delete(path)
            }
        }
    }
    const queued: QueuedWrite = { content, done: Promise.resolve().then(run) }
    queuedWrites.set(path, queued)
    return queued.done
}

export const defaultFS: FS = {
    async read(file: string) {
        return handleEnoent(() => readFile(file, 'utf-8'), null)
    },

    write: writeQueued,

    async mkdir(path: string) {
        await mkdir(path, { recursive: true })
    },

    async exists(path: string) {
        return handleEnoent(async () => {
            await statfs(path)
            return true
        }, false)
    },

    async unlink(path: string) {
        return handleEnoent(async () => {
            await unlink(path)
            return true
        }, false)
    },
}

export const readOnlyFS: FS = {
    ...defaultFS,
    write: () => {},
    mkdir: () => {},
    unlink: () => true,
}
