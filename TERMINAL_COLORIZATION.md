# Terminal Colorization for CMake Tasks

This document describes the terminal colorization feature for CMake Tools, which uses Visual Studio Code's TerminalShellIntegration API to provide colorized output for CMake builds and tests.

## Overview

By default, CMake Tools captures build and test output through stdout/stderr pipes, which strips ANSI color codes from the output. The new terminal colorization feature executes CMake commands directly in a VS Code terminal with shell integration enabled, preserving all ANSI color codes and providing a more native terminal experience.

## Benefits

- **Colorized Output**: See compiler warnings, errors, and test results in full color
- **Native Terminal Experience**: Commands run in an actual terminal, preserving all formatting
- **Shell Integration**: When available, you get proper exit codes and command tracking
- **Better Readability**: Color-coded output makes it easier to spot errors and warnings

## Configuration

Enable terminal colorization by adding this setting to your VS Code settings:

```json
{
  "cmake.options.advanced.output.useTerminalColorization": true
}
```

### Settings Locations

You can configure this setting at different levels:

- **User Settings**: Apply to all workspaces
- **Workspace Settings**: Apply only to the current workspace
- **Folder Settings** (in multi-root workspaces): Apply only to a specific folder

## How It Works

### With Shell Integration (Recommended)

When VS Code's shell integration is enabled in your terminal:

1. CMake commands are executed using the `TerminalShellIntegration.executeCommand()` API
2. The extension receives the actual exit code from the command
3. Output is displayed with full colorization in the terminal
4. Progress and status are tracked accurately

### Without Shell Integration (Fallback)

If shell integration is not available:

1. Commands are sent to the terminal using `Terminal.sendText()`
2. Output is colorized in the terminal
3. Exit codes cannot be reliably determined (assumed successful if no crash)
4. Status tracking is limited

### Enabling Shell Integration

Shell integration is automatically enabled in VS Code for most shells. To verify:

1. Open a terminal in VS Code
2. The shell integration features should work automatically
3. If not, check the [VS Code Terminal Shell Integration documentation](https://code.visualstudio.com/docs/terminal/shell-integration)

## Affected Commands

The following CMake operations use terminal colorization when enabled:

- **Build**: `cmake --build ...`
- **Install**: Build with install target
- **Clean**: Build with clean target
- **Clean Rebuild**: Clean followed by build
- **Test (CTest)**: `ctest ...`

### Not Affected

These operations continue to use the standard output channel:

- **Configure**: Configuration output is still captured for diagnostics parsing
- **Package (CPack)**: Package operations use standard output
- **Workflow**: Workflow steps use standard output

## Examples

### Before (Standard Output)

```
[ 50%] Building CXX object CMakeFiles/myapp.dir/main.cpp.o
[100%] Linking CXX executable myapp
[100%] Built target myapp
```

### After (Terminal with Colorization)

The same output appears in color:
- File paths in blue/cyan
- Percentages in green
- Warnings in yellow
- Errors in red
- Success messages in green

## Compatibility

### Requirements

- VS Code 1.85.0 or later (for TerminalShellIntegration API)
- CMake Tools extension with this feature
- A color-capable terminal

### Supported Platforms

- ✅ Linux
- ✅ macOS  
- ✅ Windows (with color-capable terminal)

### Supported Shells

Shell integration works best with:

- bash
- zsh
- fish
- PowerShell
- pwsh (PowerShell Core)

## Troubleshooting

### Color codes not appearing

**Problem**: Output appears in terminal but without colors.

**Solutions**:
- Verify your terminal supports ANSI colors
- Check that your build tools (like compiler) support color output
- Some build systems need explicit flags: `-fdiagnostics-color=always` for GCC/Clang

### Exit codes not being reported

**Problem**: Build always reports success even when it fails.

**Solutions**:
- This indicates shell integration is not working
- Check VS Code terminal settings
- Try a different shell
- Verify shell integration is enabled in terminal profile settings

### Terminal doesn't show up

**Problem**: Terminal colorization is enabled but nothing happens.

**Solutions**:
- The terminal is created but may not be visible
- Check the Terminal panel (View → Terminal)
- Look for a terminal named "CMake: Build", "CMake: CTest", etc.

### Want to go back to the old behavior

**Solution**: Simply set the configuration to `false`:

```json
{
  "cmake.options.advanced.output.useTerminalColorization": false
}
```

## Performance Considerations

- Terminal output may be slightly slower than captured output for very large builds
- Shell integration adds minimal overhead when available
- Fallback mode (sendText) has no performance impact

## Known Limitations

1. **Exit Code Detection**: Only works reliably with shell integration enabled
2. **Output Parsing**: Build diagnostics parsing may be limited when using terminals
3. **Progress Reporting**: VS Code progress UI may not update as smoothly
4. **Multiple Terminals**: Each task type gets its own terminal, which may clutter your terminal panel

## Future Enhancements

Potential improvements for future versions:

- [ ] Better exit code detection without shell integration
- [ ] Terminal multiplexing (reuse same terminal for multiple tasks)
- [ ] Integrated output parsing even in terminal mode
- [ ] Per-task terminal configuration

## See Also

- [VS Code Terminal Shell Integration](https://code.visualstudio.com/docs/terminal/shell-integration)
- [CMake Tools Documentation](docs/README.md)
- [CMake Color Output](https://cmake.org/cmake/help/latest/manual/cmake.1.html#options)
