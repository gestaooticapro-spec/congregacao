'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Session, User } from '@supabase/supabase-js'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { PerfilAcesso } from '@/types/database.types'

type AuthContextType = {
    user: User | null
    session: Session | null
    roles: PerfilAcesso[]
    loading: boolean
    canAccessPastoreio: boolean
    territoryOnly: boolean
    hasRole: (requiredRoles: PerfilAcesso[]) => boolean
    signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const logAuth = (message: string, details?: Record<string, unknown>) => {
    const timestamp = new Date().toISOString()
    if (details) {
        console.log(`[AuthProvider][${timestamp}] ${message}`, details)
        return
    }
    console.log(`[AuthProvider][${timestamp}] ${message}`)
}

async function retry<T>(fn: () => Promise<T>, retries = 2, delay = 500): Promise<T> {
    try {
        return await fn()
    } catch (error) {
        if (retries <= 0) throw error
        logAuth('Retrying auth operation', { retriesLeft: retries })
        await new Promise(resolve => setTimeout(resolve, delay))
        return retry(fn, retries - 1, delay * 2)
    }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [session, setSession] = useState<Session | null>(null)
    const [roles, setRoles] = useState<PerfilAcesso[]>([])
    const [canAccessPastoreio, setCanAccessPastoreio] = useState(false)
    const [territoryOnly, setTerritoryOnly] = useState(false)
    const [loading, setLoading] = useState(true)
    const mountedRef = useRef(false)
    const syncIdRef = useRef(0)
    const rolesRef = useRef<PerfilAcesso[]>([])
    const pastoreioRef = useRef(false)
    const resolvedUserIdRef = useRef<string | null>(null)
    const router = useRouter()

    useEffect(() => {
        rolesRef.current = roles
    }, [roles])

    useEffect(() => {
        pastoreioRef.current = canAccessPastoreio
    }, [canAccessPastoreio])

    const fetchRolesForUser = useCallback(async (userId: string, syncId: number): Promise<{ roles: PerfilAcesso[]; canAccessPastoreio: boolean; territoryOnly: boolean } | null> => {
        logAuth('Fetching roles', { userId, syncId })

        try {
            return await retry(async () => {
                const { data: member, error: memberError } = await supabase
                    .from('membros')
                    .select('id, is_sg, is_ajudante, is_anciao, is_servo_ministerial')
                    .eq('user_id', userId)
                    .maybeSingle()

                if (memberError) throw memberError
                if (!member) {
                    logAuth('No member linked to user', { userId, syncId })
                    return { roles: [], canAccessPastoreio: false, territoryOnly: false }
                }

                const [{ data: roleRows, error: rolesError }, { data: grupo, error: grupoError }] = await Promise.all([
                    supabase
                        .from('membro_perfis')
                        .select('perfil')
                        .eq('membro_id', member.id),
                    supabase
                        .from('grupos_servico')
                        .select('id')
                        .or(`superintendente_id.eq.${member.id},ajudante_id.eq.${member.id}`)
                        .maybeSingle(),
                ])

                if (rolesError) throw rolesError
                if (grupoError) throw grupoError

                const roles = (roleRows || []).map(row => row.perfil as PerfilAcesso)
                return {
                    roles,
                    canAccessPastoreio: !!(member.is_sg || member.is_ajudante || grupo),
                    territoryOnly: !member.is_anciao && !member.is_servo_ministerial && roles.includes('RT') && roles.every(role => role === 'RT' || role === 'IRMAO'),
                }
            })
        } catch (error) {
            logAuth('Failed to fetch roles', {
                userId,
                syncId,
                error: error instanceof Error ? error.message : String(error),
            })
            return null
        }
    }, [])

    const syncFromSession = useCallback(async (nextSession: Session | null, source: string) => {
        const syncId = ++syncIdRef.current
        const nextUser = nextSession?.user ?? null
        const hadRoles = rolesRef.current.length > 0
        const isBackgroundSync = source !== 'initialize' && source !== 'auth:SIGNED_IN'

        logAuth('Sync start', {
            source,
            syncId,
            hasSession: !!nextSession,
            userId: nextUser?.id ?? null,
            hadRoles,
        })

        if (!mountedRef.current) return

        setSession(nextSession)
        setUser(nextUser)

        if (!nextUser) {
            resolvedUserIdRef.current = null
            setRoles([])
            setCanAccessPastoreio(false)
            setTerritoryOnly(false)
            setLoading(false)
            logAuth('Sync finished without active session', { source, syncId })
            return
        }

        const needsBlockingLoad = resolvedUserIdRef.current !== nextUser.id
        if (needsBlockingLoad) {
            setLoading(true)
        }

        try {
            const fetchedAccess = await fetchRolesForUser(nextUser.id, syncId)

            if (!mountedRef.current || syncId !== syncIdRef.current) {
                logAuth('Discarding stale sync result', {
                    source,
                    syncId,
                    activeSyncId: syncIdRef.current,
                })
                return
            }

            if (fetchedAccess === null) {
                if (isBackgroundSync && (hadRoles || resolvedUserIdRef.current === nextUser.id)) {
                    logAuth('Background sync failed, preserving existing roles', {
                        source,
                        syncId,
                        currentRoleCount: rolesRef.current.length,
                    })
                    return
                }

                resolvedUserIdRef.current = null
                setRoles([])
                setCanAccessPastoreio(false)
                setTerritoryOnly(false)
                logAuth('Sync failed before roles could be resolved', { source, syncId })
                return
            }

            resolvedUserIdRef.current = nextUser.id
            setRoles(prevRoles => {
                const current = prevRoles.join('|')
                const next = fetchedAccess.roles.join('|')
                return current === next ? prevRoles : fetchedAccess.roles
            })
            setCanAccessPastoreio(fetchedAccess.canAccessPastoreio)
            setTerritoryOnly(fetchedAccess.territoryOnly)

            logAuth('Roles applied', {
                source,
                syncId,
                roles: fetchedAccess.roles,
                canAccessPastoreio: fetchedAccess.canAccessPastoreio,
            })
        } finally {
            if (mountedRef.current && syncId === syncIdRef.current) {
                setLoading(false)
                logAuth('Sync end', { source, syncId })
            }
        }
    }, [fetchRolesForUser])

    const signOut = useCallback(async () => {
        logAuth('Sign out requested')
        resolvedUserIdRef.current = null
        setSession(null)
        setUser(null)
        setRoles([])
        setCanAccessPastoreio(false)
        setTerritoryOnly(false)
        setLoading(false)

        try {
            const { error: globalError } = await supabase.auth.signOut({ scope: 'global' })
            if (globalError) {
                logAuth('Global sign out failed, retrying locally', { error: globalError.message })
                const { error: localError } = await supabase.auth.signOut({ scope: 'local' })
                if (localError) {
                    logAuth('Local sign out also failed', { error: localError.message })
                }
            }
        } catch (error) {
            logAuth('Unexpected sign out error', {
                error: error instanceof Error ? error.message : String(error),
            })
        }

        router.replace('/login')
        router.refresh()
    }, [router])

    useEffect(() => {
        mountedRef.current = true

        const initialize = async () => {
            logAuth('Initialization start')

            try {
                const { data: { session: initialSession }, error } = await supabase.auth.getSession()
                if (error) {
                    logAuth('Initialization getSession failed', { error: error.message })
                    if (mountedRef.current) setLoading(false)
                    return
                }

                await syncFromSession(initialSession, 'initialize')
            } catch (error) {
                logAuth('Initialization error', {
                    error: error instanceof Error ? error.message : String(error),
                })
                if (mountedRef.current) setLoading(false)
            }
        }

        void initialize()

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
            if (!mountedRef.current) return
            if (event === 'INITIAL_SESSION') return

            logAuth('Auth state changed', {
                event,
                hasSession: !!nextSession,
                userId: nextSession?.user?.id ?? null,
            })

            if (event === 'SIGNED_OUT') {
                resolvedUserIdRef.current = null
                setSession(null)
                setUser(null)
                setRoles([])
                setCanAccessPastoreio(false)
                setTerritoryOnly(false)
                setLoading(false)
                return
            }

            if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
                void syncFromSession(nextSession, `auth:${event}`)
            }
        })

        const handleFocus = async () => {
            if (!mountedRef.current) return
            logAuth('Window focus, validating session')

            try {
                const { data: { user: currentUser }, error: userError } = await supabase.auth.getUser()
                if (userError) {
                    logAuth('Focus validation failed', { error: userError.message })
                    return
                }

                if (!currentUser) return

                const { data: { session: focusedSession }, error: sessionError } = await supabase.auth.getSession()
                if (sessionError) {
                    logAuth('Focus getSession failed', { error: sessionError.message })
                    return
                }

                await syncFromSession(focusedSession, 'window-focus')
            } catch (error) {
                logAuth('Unexpected focus sync error', {
                    error: error instanceof Error ? error.message : String(error),
                })
            }
        }

        const handleVisibilityChange = async () => {
            if (document.visibilityState !== 'visible' || !mountedRef.current) return

            try {
                const { data: { session: visibleSession }, error } = await supabase.auth.getSession()
                if (error) {
                    logAuth('Visibility getSession failed', { error: error.message })
                    return
                }

                await syncFromSession(visibleSession, 'visibility-visible')
            } catch (error) {
                logAuth('Unexpected visibility sync error', {
                    error: error instanceof Error ? error.message : String(error),
                })
            }
        }

        window.addEventListener('focus', handleFocus)
        document.addEventListener('visibilitychange', handleVisibilityChange)

        return () => {
            mountedRef.current = false
            subscription.unsubscribe()
            window.removeEventListener('focus', handleFocus)
            document.removeEventListener('visibilitychange', handleVisibilityChange)
        }
    }, [syncFromSession])

    const hasRole = useCallback((requiredRoles: PerfilAcesso[]) => {
        if (loading && roles.length === 0) return false
        if (!requiredRoles || requiredRoles.length === 0) return true
        return requiredRoles.some(role => roles.includes(role))
    }, [loading, roles])

    const value = useMemo(() => ({
        user,
        session,
        roles,
        loading,
        canAccessPastoreio,
        territoryOnly,
        hasRole,
        signOut,
    }), [user, session, roles, loading, canAccessPastoreio, territoryOnly, hasRole, signOut])

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const context = useContext(AuthContext)
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider')
    }
    return context
}
