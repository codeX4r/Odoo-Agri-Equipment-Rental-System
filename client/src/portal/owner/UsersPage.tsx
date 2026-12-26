import { useState } from 'react'
import type { User } from '../data'
import { useStaff } from '../staff'
import { Button, DataTable, Input, Note, PageHead, Panel, PanelTitle, StaffForm, TextButton } from '../ui'

export function UsersPage() {
  const { data, save, t, label } = useStaff()
  const [adding, setAdding] = useState(false)
  const [problem, setProblem] = useState('')
  const { users } = data

  const yes = t('Yes', 'हाँ')
  const no = t('No', 'नहीं')
  const own = t('Own only', 'सिर्फ़ अपना')
  /** From the role permissions in docs/PRD.md. */
  const permissions = [
    { action: t('Book and schedule', 'बुकिंग और समय'), access: [yes, yes, no, no, t('Request only', 'सिर्फ़ अनुरोध')] },
    { action: t('Record work', 'काम दर्ज करना'), access: [yes, yes, no, own, no] },
    { action: t('Approve work', 'काम मंज़ूर करना'), access: [yes, yes, no, no, own] },
    { action: t('Settle disputes', 'विवाद सुलझाना'), access: [yes, yes, no, no, no] },
    { action: t('Make bills and take payment', 'बिल और भुगतान'), access: [yes, yes, no, no, no] },
    { action: t('See bills', 'बिल देखना'), access: [yes, yes, no, no, own] },
    { action: t('Repairs and spare parts', 'मरम्मत और पुर्ज़े'), access: [yes, yes, t('Assigned only', 'सिर्फ़ सौंपा हुआ'), t('Report only', 'सिर्फ़ सूचना'), no] },
    { action: t('Rates, profit, loans and users', 'दर, कमाई, क़र्ज़, उपयोगकर्ता'), access: [yes, no, no, no, no] },
  ]

  function add({ name, role, login }: Record<string, string>) {
    if (users.some((user) => user.login === login)) return setProblem(t('This sign-in is already used.', 'यह साइन इन पहले से है।'))
    save({ ...data, users: [...users, { name, role, login, active: true }] }, ['Added user', 'उपयोगकर्ता जोड़ा'], name, role)
    setAdding(false)
  }

  const toggle = (user: User) =>
    save(
      { ...data, users: users.map((item) => (item === user ? { ...item, active: !item.active } : item)) },
      user.active ? ['Stopped user', 'उपयोगकर्ता बंद किया'] : ['Allowed user', 'उपयोगकर्ता चालू किया'],
      user.name,
      user.role,
    )

  return (
    <>
      <PageHead title={t('Users & roles', 'उपयोगकर्ता और भूमिका')} body={t('Who can sign in and what they can do', 'कौन साइन इन कर सकता है और क्या कर सकता है')}>
        <Button onClick={() => setAdding(true)}>{t('Add user', 'उपयोगकर्ता जोड़ें')}</Button>
      </PageHead>
      <Note>{t('Sign-in is not connected yet, so this list does not control access. No invites are sent.', 'साइन इन अभी जुड़ा नहीं है, इसलिए यह सूची पहुँच नहीं रोकती। कोई निमंत्रण नहीं भेजा जाता।')}</Note>
      {adding && (
        <Panel>
          <PanelTitle>{t('Add user', 'उपयोगकर्ता जोड़ें')}</PanelTitle>
          <StaffForm submit={t('Save user', 'सहेजें')} onSubmit={add} onCancel={() => setAdding(false)}>
            <Input name="name" label={t('Name', 'नाम')} />
            <Input name="role" label={t('Role', 'भूमिका')} defaultValue="Operator" options={['Manager', 'Mechanic', 'Operator'].map((value) => ({ value, label: label(value) }))} />
            <Input name="login" label={t('Mobile number or email', 'मोबाइल नंबर या ईमेल')} onChange={() => setProblem('')} />
            <p role="alert" className="font-semibold text-error">
              {problem}
            </p>
          </StaffForm>
        </Panel>
      )}
      <Panel index={1}>
        <DataTable
          rows={users}
          rowKey={(user) => user.login}
          columns={[
            { label: t('Name', 'नाम'), value: (user) => user.name },
            { label: t('Role', 'भूमिका'), value: (user) => label(user.role) },
            { label: t('Sign-in', 'साइन इन'), value: (user) => user.login },
            { label: t('Status', 'स्थिति'), value: (user) => (user.active ? 'Active' : 'Stopped'), look: 'status' },
          ]}
          actions={(user) => user.role !== 'Owner' && <TextButton onClick={() => toggle(user)}>{user.active ? t('Stop', 'बंद करें') : t('Allow again', 'फिर चालू करें')}</TextButton>}
        />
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
