export interface Command {
  id: string;
  description: string;
  execute(): void;
  undo(): void;
  toJSON(): Record<string, unknown>;
}

/**
 * Groups multiple Commands into a single atomic Undo/Redo transaction.
 */
export class CompositeCommand implements Command {
  id: string;
  description: string;
  private commands: Command[];
  private alreadyExecuted: boolean;

  constructor(
    description: string,
    commands: Command[],
    alreadyExecuted = false
  ) {
    this.id = `cmd_group_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.description = description;
    this.commands = [...commands];
    this.alreadyExecuted = alreadyExecuted;
  }

  execute(): void {
    if (this.alreadyExecuted) {
      this.alreadyExecuted = false;
      return;
    }
    for (const cmd of this.commands) {
      cmd.execute();
    }
  }

  undo(): void {
    for (let i = this.commands.length - 1; i >= 0; i--) {
      this.commands[i].undo();
    }
  }

  getCommands(): ReadonlyArray<Command> {
    return this.commands;
  }

  toJSON(): Record<string, unknown> {
    return {
      type: 'CompositeCommand',
      id: this.id,
      description: this.description,
      commands: this.commands.map((c) => c.toJSON()),
    };
  }
}

export class HistoryManager {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private maxDepth: number;
  private activeBatch: Command[] | null = null;

  constructor(maxDepth = 100) {
    this.maxDepth = maxDepth;
  }

  executeCommand(command: Command): void {
    command.execute();
    if (this.activeBatch) {
      this.activeBatch.push(command);
      return;
    }
    this.undoStack.push(command);
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = []; // Clear redo chain on new mutation
  }

  /**
   * Runs `fn` and collapses all commands executed inside it into a single atomic CompositeCommand.
   * Returns the created CompositeCommand id (if any commands ran).
   */
  runAtomicGroup<T>(
    description: string,
    fn: () => T
  ): { result: T; groupId?: string; commandCount: number } {
    if (this.activeBatch) {
      // Nested group: append directly to outer batch
      const result = fn();
      return { result, commandCount: 0 };
    }

    const batch: Command[] = [];
    this.activeBatch = batch;
    let result: T;
    try {
      result = fn();
    } finally {
      this.activeBatch = null;
    }

    if (batch.length === 0) {
      return { result, commandCount: 0 };
    }

    if (batch.length === 1) {
      this.undoStack.push(batch[0]);
      if (this.undoStack.length > this.maxDepth) {
        this.undoStack.shift();
      }
      this.redoStack = [];
      return { result, groupId: batch[0].id, commandCount: 1 };
    }

    const composite = new CompositeCommand(description, batch, true);
    this.undoStack.push(composite);
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    return { result, groupId: composite.id, commandCount: batch.length };
  }

  undo(): Command | undefined {
    const command = this.undoStack.pop();
    if (command) {
      command.undo();
      this.redoStack.push(command);
    }
    return command;
  }

  redo(): Command | undefined {
    const command = this.redoStack.pop();
    if (command) {
      command.execute();
      this.undoStack.push(command);
    }
    return command;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  getUndoCount(): number {
    return this.undoStack.length;
  }

  getRedoCount(): number {
    return this.redoStack.length;
  }

  getUndoStack(): ReadonlyArray<Command> {
    return this.undoStack;
  }

  getRedoStack(): ReadonlyArray<Command> {
    return this.redoStack;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  serializeHistory(): {
    undo: Array<Record<string, unknown>>;
    redo: Array<Record<string, unknown>>;
  } {
    return {
      undo: this.undoStack.map((cmd) => cmd.toJSON()),
      redo: this.redoStack.map((cmd) => cmd.toJSON()),
    };
  }
}

