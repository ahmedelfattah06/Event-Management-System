import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';
import { Chip, EventStatusChip, TicketStatusChip } from './Chip';
import { EmptyState, ErrorState } from './Feedback';
import { TicketShape } from './TicketShape';

describe('Button', () => {
  it('renders its label and fires onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Book now</Button>);
    const button = screen.getByRole('button', { name: 'Book now' });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled and shows a spinner while loading', () => {
    const { container } = render(<Button loading>Paying</Button>);
    const button = screen.getByRole('button', { name: 'Paying' });
    expect(button).toBeDisabled();
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('does not fire onClick when disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Sold out
      </Button>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Sold out' }));
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('status chips', () => {
  it('renders a neutral chip by default', () => {
    render(<Chip>Draft</Chip>);
    expect(screen.getByText('Draft')).toHaveClass('chip', 'chip-neutral');
  });

  it('maps event statuses to their tone', () => {
    const { rerender } = render(<EventStatusChip status="PUBLISHED" label="Published" />);
    expect(screen.getByText('Published')).toHaveClass('chip-granted');
    rerender(<EventStatusChip status="CANCELLED" label="Cancelled" />);
    expect(screen.getByText('Cancelled')).toHaveClass('chip-invalid');
    rerender(<EventStatusChip status="PENDING_APPROVAL" label="Pending" />);
    expect(screen.getByText('Pending')).toHaveClass('chip-marigold');
  });

  it('maps ticket statuses to their tone', () => {
    render(<TicketStatusChip status="USED" label="Used" />);
    expect(screen.getByText('Used')).toHaveClass('chip-used');
  });
});

describe('TicketShape', () => {
  it('renders its children and a perforation', () => {
    const { container } = render(
      <TicketShape>
        <p>Admit one</p>
      </TicketShape>,
    );
    expect(screen.getByText('Admit one')).toBeInTheDocument();
    expect(container.querySelector('.ticket-shape')).toBeTruthy();
  });
});

describe('feedback states', () => {
  it('renders an empty state with a title and description', () => {
    render(<EmptyState title="No tickets yet" description="Book an event to see it here." />);
    expect(screen.getByText('No tickets yet')).toBeInTheDocument();
    expect(screen.getByText('Book an event to see it here.')).toBeInTheDocument();
  });

  it('renders an error state and retries', async () => {
    const onRetry = vi.fn();
    render(<ErrorState message="Something broke" onRetry={onRetry} />);
    expect(screen.getByText('Something broke')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
