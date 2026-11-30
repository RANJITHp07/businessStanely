"use client"

import { useCallback, useEffect, useState } from "react"

const STORAGE_PREFIX = "table-filter:"

export function hasStoredFilter(key: string) {
    try {
        return window.sessionStorage.getItem(STORAGE_PREFIX + key) !== null
    } catch {
        return false
    }
}

/**
 * Filter state that survives leaving the page and coming back, for the length of
 * the browser session. `key` must be unique per filter.
 */
export function useStoredFilter<T>(key: string, initial: T) {
    const [value, setValue] = useState<T>(initial)

    // Restored after the first paint so server and client markup match.
    useEffect(() => {
        try {
            const raw = window.sessionStorage.getItem(STORAGE_PREFIX + key)
            if (raw !== null) setValue(JSON.parse(raw) as T)
        } catch {
            // Storage unavailable or corrupt: keep the default.
        }
    }, [key])

    const set = useCallback((next: T) => {
        setValue(next)
        try {
            window.sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(next))
        } catch {
            // Storage unavailable: the filter just won't persist.
        }
    }, [key])

    return [value, set] as const
}
