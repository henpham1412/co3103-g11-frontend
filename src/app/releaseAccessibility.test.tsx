import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it } from 'vitest'
import NotFoundPage from './NotFoundPage'

it('provides one keyboard-activated home link and a semantic 404 heading', async () => {
  render(
    <MemoryRouter initialEntries={['/missing']}>
      <Routes>
        <Route path="/" element={<h1>Account overview</h1>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>,
  )
  expect(screen.getByRole('heading', { name: /404.*page not found/i, level: 1 })).toBeInTheDocument()
  const link = screen.getByRole('link', { name: 'Back Home' })
  expect(link).toHaveAttribute('href', '/')
  expect(screen.queryByRole('button', { name: 'Back Home' })).not.toBeInTheDocument()
  const user = userEvent.setup()
  await user.tab()
  expect(link).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('heading', { name: 'Account overview' })).toBeInTheDocument()
})
