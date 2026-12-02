import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Task } from '../api/types';
import { useUiStore } from '../stores/ui';
import { TaskBars } from './TaskBars';

type BarTask = Pick<Task, 'planned_hours' | 'allocated_hours' | 'unallocated_hours' | 'logged_hours' | 'over_planned' | 'excess_hours'>;

const task = (overrides: Partial<BarTask>): BarTask => ({
  planned_hours: 40,
  allocated_hours: 0,
  unallocated_hours: 40,
  logged_hours: 0,
  over_planned: false,
  excess_hours: 0,
  ...overrides,
});

const width = (testId: string) => (screen.getByTestId(testId) as HTMLElement).style.width;

describe('TaskBars', () => {
  beforeEach(() => useUiStore.setState({ lang: 'en' }));

  it('renders the three bars with allocated share and the unallocated remainder highlighted', () => {
    render(<TaskBars task={task({ allocated_hours: 30, unallocated_hours: 10, logged_hours: 10 })} />);
    expect(screen.getByText('Total duration: 40 h')).toBeInTheDocument();
    expect(screen.getByText(/Allocated: 30 h \(75%\) · unallocated: 10 h/)).toBeInTheDocument();
    expect(screen.getByText('Logged: 10 h (25%)')).toBeInTheDocument();
    expect(width('bar-allocated')).toBe('75%');
    expect(width('bar-unallocated')).toBe('25%');
    expect(width('bar-logged')).toBe('25%');
    expect(width('bar-excess')).toBe('0%');
    expect(screen.queryByTestId('excess-label')).not.toBeInTheDocument();
  });

  it('highlights the excess when logged hours exceed planned hours, rescaling the track', () => {
    const { container } = render(
      <TaskBars task={task({ planned_hours: 16, allocated_hours: 16, unallocated_hours: 0, logged_hours: 20, over_planned: true, excess_hours: 4 })} />,
    );
    // traccia scalata su 20 h: pianificato = 80%, eccedenza = 20%
    expect(width('bar-logged')).toBe('80%');
    expect(width('bar-excess')).toBe('20%');
    expect(screen.getByTestId('excess-label')).toHaveTextContent('excess +4 h');
    expect(container.querySelector('[data-bar="logged"]')).toHaveClass('is-excess');
    expect(container.querySelectorAll('.bar-marker')).toHaveLength(2);
  });

  it('shows a compact summary line in the compact variant', () => {
    useUiStore.setState({ lang: 'it' });
    render(<TaskBars compact task={task({ allocated_hours: 8, unallocated_hours: 32, logged_hours: 2 })} />);
    expect(screen.getByText('Pian. 40 h · Ass. 8 h · Cons. 2 h')).toBeInTheDocument();
    expect(screen.getByText(/32 h da assegnare/)).toBeInTheDocument();
  });

  it('handles tasks without planned hours', () => {
    render(<TaskBars task={task({ planned_hours: 0, unallocated_hours: 0 })} />);
    expect(width('bar-allocated')).toBe('0%');
    expect(width('bar-unallocated')).toBe('0%');
  });
});
