import { useEffect, useState } from 'react'
import { api, ApiError, type SessionUser } from '../../api'
import { useSession } from '../../session'
import { shortestPassword } from '../../signInForm'
import { useStaff } from '../staff'
import { Button, DataTable, Input, Note, PageHead, Panel, PanelTitle, StaffForm, Tabs, TextButton } from '../ui'

type NewStaff = { name: string; email: string; phone: string; role: string; temporary_password: string }

function AddStaff({ onAdd, onCancel }: { onAdd: (staff: NewStaff) => Promise<void>; onCancel: () => void }) {
  const { t, label } = useStaff()
  const [busy, setBusy] = useState(false)

  return (
    <Panel>
      <PanelTitle>{t('Add staff', 'स्टाफ़ जोड़ें')}</PanelTitle>
      <StaffForm
        submit={t('Save account', 'खाता सहेजें')}
        busy={busy}
        onCancel={onCancel}
        onSubmit={(values) => {
          setBusy(true)
          void onAdd(values as NewStaff).finally(() => setBusy(false))
        }}
      >
        <Input name="name" label={t('Name', 'नाम')} maxLength={100} />
        <Input name="role" label={t('Role', 'भूमिका')} options={['operator', 'manager', 'mechanic', 'owner'].map((value) => ({ value, label: label(value[0].toUpperCase() + value.slice(1)) }))} />
        <Input name="email" type="email" label={t('Email to sign in with', 'साइन इन का ईमेल')} autoComplete="off" />
        <Input name="phone" type="tel" label={t('Phone (optional)', 'फ़ोन (ज़रूरी नहीं)')} optional />
        <Input
          name="temporary_password"
          label={t('Temporary password', 'अस्थायी पासवर्ड')}
          hint={t('At least 10 characters. Tell them yourself. They must change it when they sign in.', 'कम से कम 10 अक्षर। उन्हें ख़ुद बताएँ। साइन इन करने पर उन्हें इसे बदलना होगा।')}
          minLength={shortestPassword}
          maxLength={128}
          autoComplete="off"
        />
      </StaffForm>
    </Panel>
  )
}

/** Real accounts from the server. The owner adds staff. Farmers create their own accounts on the sign-in page. */
export function UsersPage() {
  const { t, label } = useStaff()
  const { user: me } = useSession()
  const [type, setType] = useState<'staff' | 'farmer'>('staff')
  const [users, setUsers] = useState<SessionUser[] | null>(null)
  const [resetting, setResetting] = useState<SessionUser | null>(null)
  const [adding, setAdding] = useState(false)
  const [stopping, setStopping] = useState<SessionUser | null>(null) // has booked work
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState<unknown>(null)

  const yes = t('Yes', 'हाँ')
  const no = t('No', 'नहीं')
  const own = t('Own only', 'सिर्फ़ अपना')
  /** What the server allows today. */
  const permissions = [
    { action: t('Book and schedule', 'बुकिंग और समय'), access: [yes, yes, no, no, t('Request only', 'सिर्फ़ अनुरोध')] },
    { action: t('Record work', 'काम दर्ज करना'), access: [yes, yes, no, own, no] },
    { action: t('Approve work', 'काम मंज़ूर करना'), access: [yes, yes, no, no, own] },
    { action: t('Settle disputes', 'विवाद सुलझाना'), access: [yes, yes, no, no, no] },
    { action: t('Make bills and take payment', 'बिल और भुगतान'), access: [yes, yes, no, no, no] },
    { action: t('See bills', 'बिल देखना'), access: [yes, yes, no, no, own] },
    { action: t('Repairs and spare parts', 'मरम्मत और पुर्ज़े'), access: [t('See only', 'सिर्फ़ देखना'), t('See only', 'सिर्फ़ देखना'), yes, t('Report only', 'सिर्फ़ सूचना'), no] },
    { action: t('Rates, profit, loans and users', 'दर, कमाई, क़र्ज़, उपयोगकर्ता'), access: [yes, no, no, no, no] },
  ]

  const reason =
    failure instanceof ApiError && failure.code !== 'UNREACHABLE'
      ? `${t('Not done.', 'नहीं हुआ।')} ${failure.message}`
      : t('The server is not answering. Please try again.', 'सर्वर से जवाब नहीं मिला। कृपया फिर कोशिश करें।')

  useEffect(() => {
    let current = true // ignores an answer that arrives after the tab changed
    api<{ items: SessionUser[] }>('GET', `/users?type=${type}&limit=100`).then(
      ({ items }) => current && setUsers(items),
      (error) => current && setFailure(error),
    )
    return () => {
      current = false
    }
  }, [type])

  async function change(user: SessionUser, changes: { active: boolean; move_bookings?: true } | { temporary_password: string }, done: string) {
    setFailure(null)
    setMessage('')
    setStopping(null)
    try {
      const updated = await api<SessionUser>('PATCH', `/users/${user.id}`, changes)
      setUsers((list) => list && list.map((item) => (item.id === updated.id ? updated : item)))
      setResetting(null)
      setMessage(`${updated.name}: ${done}`)
    } catch (error) {
      setFailure(error)
      if (error instanceof ApiError && error.code === 'OPERATOR_BOOKED') setStopping(user)
    }
  }

  async function add({ phone, ...staff }: NewStaff) {
    setFailure(null)
    setMessage('')
    try {
      const made = await api<SessionUser>('POST', '/users', { ...staff, ...(phone && { phone }) })
      if (type === 'staff') setUsers((list) => list && [...list, made])
      setAdding(false)
      setMessage(`${made.name}: ${t('account made. Tell them the temporary password.', 'खाता बन गया। उन्हें अस्थायी पासवर्ड बताएँ।')}`)
    } catch (error) {
      setFailure(error)
    }
  }

  const toggle = (user: SessionUser) =>
    change(user, { active: !user.active }, user.active ? t('stopped and signed out', 'बंद और साइन आउट किया') : t('can sign in again', 'फिर साइन इन कर सकते हैं'))

  return (
    <>
      <PageHead title={t('Users & roles', 'उपयोगकर्ता और भूमिका')} body={t('Who can sign in and what they can do. Farmers create their own accounts.', 'कौन साइन इन कर सकता है और क्या कर सकता है। किसान अपना खाता ख़ुद बनाते हैं।')}>
        {!adding && <Button onClick={() => setAdding(true)}>{t('Add staff', 'स्टाफ़ जोड़ें')}</Button>}
      </PageHead>
      <div role="status">{(failure !== null || message) && <Note>{failure === null ? message : reason}</Note>}</div>
      {stopping && (
        <Button look="danger" onClick={() => change(stopping, { active: false, move_bookings: true }, t('stopped. The booked work is back in the queue.', 'बंद किया। तय काम फिर कतार में है।'))}>
          {t(`Stop ${stopping.name} and return the work to the queue`, `${stopping.name} को बंद करें और काम कतार में भेजें`)}
        </Button>
      )}
      {adding && <AddStaff onAdd={add} onCancel={() => setAdding(false)} />}
      {resetting && (
        <Panel key={resetting.id}>
          <PanelTitle>
            {t('Temporary password for', 'अस्थायी पासवर्ड:')} {resetting.name}
          </PanelTitle>
          <StaffForm
            submit={t('Set password', 'पासवर्ड सेट करें')}
            onSubmit={({ password }) => change(resetting, { temporary_password: password }, t('temporary password set. Tell them yourself.', 'अस्थायी पासवर्ड सेट हुआ। उन्हें ख़ुद बताएँ।'))}
            onCancel={() => setResetting(null)}
          >
            <Input
              name="password"
              label={t('Temporary password', 'अस्थायी पासवर्ड')}
              hint={t('At least 10 characters. They must change it when they sign in.', 'कम से कम 10 अक्षर। साइन इन करने पर उन्हें इसे बदलना होगा।')}
              minLength={shortestPassword}
              maxLength={128}
              autoComplete="off"
            />
          </StaffForm>
        </Panel>
      )}
      <Panel index={1}>
        <Tabs
          value={type}
          options={[
            { value: 'staff', label: t('Staff', 'स्टाफ़') },
            { value: 'farmer', label: t('Farmers (first 100)', 'किसान (पहले 100)') },
          ]}
          onChange={(next) => {
            if (next === type) return
            setType(next)
            setUsers(null)
            setResetting(null)
            setMessage('')
            setFailure(null)
          }}
        />
        {users ? (
          <DataTable
            rows={users}
            rowKey={(user) => user.id}
            columns={[
              { label: t('Name', 'नाम'), value: (user) => user.name },
              { label: t('Role', 'भूमिका'), value: (user) => label(user.role[0].toUpperCase() + user.role.slice(1)) },
              { label: t('Sign-in', 'साइन इन'), value: (user) => user.email },
              { label: t('Status', 'स्थिति'), value: (user) => (user.active ? 'Active' : 'Stopped'), look: 'status' },
            ]}
            actions={(user) =>
              user.id !== me?.id && (
                <>
                  <TextButton onClick={() => toggle(user)}>{user.active ? t('Stop', 'बंद करें') : t('Allow again', 'फिर चालू करें')}</TextButton>
                  <TextButton onClick={() => setResetting(user)}>{t('Reset password', 'पासवर्ड बदलें')}</TextButton>
                </>
              )
            }
          />
        ) : (
          failure === null && <p className="py-6 text-sm text-muted">{t('Loading…', 'लोड हो रहा है…')}</p>
        )}
      </Panel>
      <Panel index={2}>
        <PanelTitle>{t('What each role can do', 'कौन क्या कर सकता है')}</PanelTitle>
        <DataTable
          rows={permissions}
          rowKey={(permission) => permission.action}
          columns={[
            { label: t('Action', 'काम'), value: (permission) => permission.action },
            ...['Owner', 'Manager', 'Mechanic', 'Operator'].map((role, index) => ({ label: label(role), value: (permission: (typeof permissions)[number]) => permission.access[index] })),
            { label: t('Farmer', 'किसान'), value: (permission) => permission.access[4] },
          ]}
        />
      </Panel>
    </>
  )
}
