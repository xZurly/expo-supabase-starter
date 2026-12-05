import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { MemoryStore } from '@/data/memory-store';
import type { LocalStore } from '@/data/types';
import { DataProvider } from '@/providers/data-provider';
import { ALICE, BOB, testUuid } from '@/test-utils/fake-remote';
import { renderWithTheme } from '@/test-utils/render';

import { TaskList } from '../task-list';

/** Emulates per-account persistence: each account's data survives remounts. */
function createDevice() {
  const disk: Record<string, ReturnType<MemoryStore['snapshot']>> = {};
  const opened: LocalStore[] = [];
  const openStore = async (userId: string) => {
    const store = new MemoryStore(userId, disk[userId], (snapshot) => {
      disk[userId] = snapshot;
    });
    opened.push(store);
    return store;
  };
  return { disk, opened, openStore };
}

function App({
  userId,
  openStore,
}: {
  userId: string;
  openStore: (id: string) => Promise<LocalStore>;
}) {
  return (
    <DataProvider
      key={userId}
      userId={userId}
      openStore={openStore}
      remote={null}
      createId={() => testUuid()}>
      <TaskList />
    </DataProvider>
  );
}

async function addTask(title: string) {
  await fireEvent.changeText(screen.getByLabelText('New task'), title);
  await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  await screen.findByText(title);
}

describe('TaskList (offline-first)', () => {
  it('adds, completes and deletes tasks without a network', async () => {
    const device = createDevice();
    await renderWithTheme(<App userId={ALICE} openStore={device.openStore} />);
    await screen.findByText('No tasks yet');

    await addTask('Buy milk');

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Buy milk' }));
    // The store persists every change synchronously to the emulated disk.
    await waitFor(() => expect(device.disk[ALICE]?.tasks[0]?.completed).toBe(true));

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Buy milk' }));
    await waitFor(() => expect(screen.queryByText('Buy milk')).toBeNull());
  });

  it("never shows one account's data to another account on the same device", async () => {
    const device = createDevice();
    const view = await renderWithTheme(<App userId={ALICE} openStore={device.openStore} />);
    await screen.findByText('No tasks yet');
    await addTask("Alice's secret");

    // Bob signs in on the same device.
    await view.rerender(<App userId={BOB} openStore={device.openStore} />);
    await screen.findByText('No tasks yet');
    expect(screen.queryByText("Alice's secret")).toBeNull();

    // Alice comes back and her offline data is still there.
    await view.rerender(<App userId={ALICE} openStore={device.openStore} />);
    expect(await screen.findByText("Alice's secret")).toBeTruthy();
  });
});
