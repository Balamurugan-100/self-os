import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

/// Obsidian / Linear Dark design tokens
class Obsidian {
  static const bg = Color(0xFF09090B);
  static const surface = Color(0xFF111114);
  static const surfaceRaised = Color(0xFF18181C);
  static const hairline = Color(0x14FFFFFF); // ~8% white
  static const hairlineStrong = Color(0x24FFFFFF);

  static const ink = Color(0xFFF4F4F5);
  static const inkSecondary = Color(0xFFA1A1AA);
  static const inkMuted = Color(0xFF6B6B76);

  // Restrained accents
  static const accent = Color(0xFF7B7BFF);
  static const accentSoft = Color(0x227B7BFF);
  static const mint = Color(0xFF34D399);
  static const amber = Color(0xFFF59E0B);
  static const coral = Color(0xFFF87171);

  static const mono = [FontFeature.tabularFigures()];
}

ThemeData buildObsidianTheme() {
  final scheme = const ColorScheme.dark(
    primary: Obsidian.accent,
    onPrimary: Color(0xFF09090B),
    secondary: Obsidian.ink,
    onSecondary: Obsidian.bg,
    surface: Obsidian.surface,
    onSurface: Obsidian.ink,
    error: Obsidian.coral,
    onError: Obsidian.bg,
    outline: Obsidian.hairline,
  );

  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: scheme,
    scaffoldBackgroundColor: Obsidian.bg,
    canvasColor: Obsidian.bg,
    splashColor: Obsidian.accentSoft,
    highlightColor: Colors.transparent,
    appBarTheme: const AppBarTheme(
      backgroundColor: Obsidian.bg,
      foregroundColor: Obsidian.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleSpacing: 20,
      titleTextStyle: TextStyle(
        color: Obsidian.ink,
        fontSize: 22,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.6,
      ),
    ),
    textTheme: const TextTheme(
      bodyLarge: TextStyle(color: Obsidian.ink, fontSize: 15, letterSpacing: -0.1),
      bodyMedium: TextStyle(color: Obsidian.ink, fontSize: 14, letterSpacing: -0.1),
      bodySmall: TextStyle(color: Obsidian.inkMuted, fontSize: 12),
    ),
    iconTheme: const IconThemeData(color: Obsidian.inkSecondary, size: 20),
    dividerTheme: const DividerThemeData(
      color: Obsidian.hairline,
      thickness: 0.5,
      space: 0.5,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Obsidian.surfaceRaised,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: Obsidian.hairline, width: 0.8),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: Obsidian.hairline, width: 0.8),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: Obsidian.accent, width: 1.1),
      ),
      labelStyle: const TextStyle(color: Obsidian.inkMuted, fontSize: 12.5),
      hintStyle: const TextStyle(color: Obsidian.inkMuted, fontSize: 13.5),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Obsidian.ink,
        foregroundColor: Obsidian.bg,
        elevation: 0,
        minimumSize: const Size(0, 42),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        textStyle: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, letterSpacing: -0.1),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: Obsidian.ink,
        side: const BorderSide(color: Obsidian.hairlineStrong, width: 0.8),
        minimumSize: const Size(0, 38),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: Obsidian.inkSecondary,
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
      ),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Obsidian.surface,
      modalBackgroundColor: Obsidian.surface,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      dragHandleColor: Obsidian.hairlineStrong,
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: Obsidian.surface,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Obsidian.hairline),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: Obsidian.surfaceRaised,
      contentTextStyle: const TextStyle(color: Obsidian.ink, fontSize: 13),
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: const BorderSide(color: Obsidian.hairlineStrong),
      ),
    ),
    floatingActionButtonTheme: FloatingActionButtonThemeData(
      backgroundColor: Obsidian.ink,
      foregroundColor: Obsidian.bg,
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    checkboxTheme: CheckboxThemeData(
      shape: const CircleBorder(),
      side: const BorderSide(color: Obsidian.inkMuted, width: 1.4),
      fillColor: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) return Obsidian.accent;
        return Colors.transparent;
      }),
      checkColor: WidgetStateProperty.all(Obsidian.bg),
    ),
    popupMenuTheme: PopupMenuThemeData(
      color: Obsidian.surfaceRaised,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: Obsidian.hairlineStrong),
      ),
    ),
  );
}

// ---------- Formatters ----------

final _inrFormat = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2);
final _inrCompact = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);

String formatInr(num value, {bool hidden = false, bool compact = false}) {
  if (hidden) return '₹ ••••••';
  return compact ? _inrCompact.format(value) : _inrFormat.format(value);
}

String formatMinutes(int total) {
  final hrs = total ~/ 60;
  final mins = total % 60;
  return hrs > 0 ? '${hrs}h ${mins}m' : '${mins}m';
}

String formatClock(int totalSeconds) {
  final safe = totalSeconds < 0 ? 0 : totalSeconds;
  final hrs = safe ~/ 3600;
  final mins = (safe % 3600) ~/ 60;
  final secs = safe % 60;
  String pad(int n) => n.toString().padLeft(2, '0');
  return hrs > 0 ? '$hrs:${pad(mins)}:${pad(secs)}' : '${pad(mins)}:${pad(secs)}';
}

String toDateKey(DateTime date) {
  String pad(int n) => n.toString().padLeft(2, '0');
  return '${date.year}-${pad(date.month)}-${pad(date.day)}';
}

DateTime parseDateKey(String key) {
  final parts = key.split('-').map(int.parse).toList();
  return DateTime(parts[0], parts[1], parts[2]);
}

Color priorityDotColor(String value) {
  switch (value.toLowerCase()) {
    case 'urgent':
      return Obsidian.coral;
    case 'high':
      return Obsidian.amber;
    case 'medium':
      return Obsidian.accent;
    case 'low':
      return Obsidian.inkMuted;
    case 'learned':
    case 'done':
    case 'salary':
      return Obsidian.mint;
    case 'learning':
      return Obsidian.amber;
    default:
      return Obsidian.inkSecondary;
  }
}

// ---------- Crafted Reusable Components ----------

/// Single tonal surface group with inset hairline dividers between rows.
class ObsidianGroup extends StatelessWidget {
  final List<Widget> children;
  final EdgeInsetsGeometry? padding;

  const ObsidianGroup({super.key, required this.children, this.padding});

  @override
  Widget build(BuildContext context) {
    if (children.isEmpty) return const SizedBox.shrink();
    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: Obsidian.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Obsidian.hairline, width: 0.7),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (int i = 0; i < children.length; i++) ...[
            children[i],
            if (i < children.length - 1)
              const Divider(height: 0.5, thickness: 0.5, indent: 16, endIndent: 16, color: Obsidian.hairline),
          ],
        ],
      ),
    );
  }
}

/// Section header with crisp uppercase tracking + optional right action.
class SectionLabel extends StatelessWidget {
  final String label;
  final String? actionLabel;
  final VoidCallback? onAction;

  const SectionLabel({super.key, required this.label, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 2, right: 2, bottom: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label.toUpperCase(),
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.8,
              color: Obsidian.inkMuted,
            ),
          ),
          if (actionLabel != null && onAction != null)
            GestureDetector(
              onTap: onAction,
              child: Text(
                actionLabel!,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: Obsidian.inkSecondary,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Linear-style underline tab bar (replaces clunky Material ChoiceChips).
class ObsidianTabs extends StatelessWidget {
  final List<(String, String)> items;
  final String selected;
  final ValueChanged<String> onSelected;

  const ObsidianTabs({
    super.key,
    required this.items,
    required this.selected,
    required this.onSelected,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: Obsidian.hairline, width: 0.8)),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: items.map((item) {
            final active = item.$1 == selected;
            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => onSelected(item.$1),
              child: Container(
                padding: const EdgeInsets.fromLTRB(4, 8, 20, 10),
                decoration: BoxDecoration(
                  border: Border(
                    bottom: BorderSide(
                      color: active ? Obsidian.ink : Colors.transparent,
                      width: 1.6,
                    ),
                  ),
                ),
                child: Text(
                  item.$2,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: active ? FontWeight.w600 : FontWeight.w400,
                    color: active ? Obsidian.ink : Obsidian.inkMuted,
                    letterSpacing: -0.1,
                  ),
                ),
              ),
            );
          }).toList(),
        ),
      ),
    );
  }
}

/// Minimal monochrome dot + label meta badge (no rainbow pill soup).
class DotTag extends StatelessWidget {
  final String label;
  final Color color;

  const DotTag({super.key, required this.label, required this.color});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 6,
          height: 6,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        const SizedBox(width: 5),
        Text(
          label,
          style: const TextStyle(fontSize: 12, color: Obsidian.inkSecondary, fontWeight: FontWeight.w500),
        ),
      ],
    );
  }
}

/// Ultra-thin rounded progress bar.
class ThinBar extends StatelessWidget {
  final double value;
  final Color color;
  final double height;

  const ThinBar({super.key, required this.value, this.color = Obsidian.accent, this.height = 3});

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: SizedBox(
        height: height,
        child: Stack(
          fit: StackFit.expand,
          children: [
            const ColoredBox(color: Obsidian.surfaceRaised),
            FractionallySizedBox(
              alignment: Alignment.centerLeft,
              widthFactor: value.clamp(0.0, 1.0),
              child: ColoredBox(color: color),
            ),
          ],
        ),
      ),
    );
  }
}

/// Custom painted circular ring (used for focus timer & habit completion).
class RingGauge extends StatelessWidget {
  final double progress;
  final double size;
  final double strokeWidth;
  final Color color;
  final Widget child;

  const RingGauge({
    super.key,
    required this.progress,
    this.size = 180,
    this.strokeWidth = 6,
    this.color = Obsidian.accent,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: Stack(
        alignment: Alignment.center,
        children: [
          CustomPaint(
            size: Size(size, size),
            painter: _RingPainter(
              progress: progress.clamp(0.0, 1.0),
              strokeWidth: strokeWidth,
              color: color,
            ),
          ),
          child,
        ],
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  final double progress;
  final double strokeWidth;
  final Color color;

  _RingPainter({required this.progress, required this.strokeWidth, required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (size.width - strokeWidth) / 2;
    final track = Paint()
      ..color = Obsidian.hairline
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;
    final fill = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = strokeWidth;

    canvas.drawCircle(center, radius, track);
    if (progress > 0) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        -math.pi / 2,
        2 * math.pi * progress,
        false,
        fill,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _RingPainter old) =>
      old.progress != progress || old.color != color || old.strokeWidth != strokeWidth;
}

class ObsidianEmpty extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  const ObsidianEmpty({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 48),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 26, color: Obsidian.inkMuted),
          const SizedBox(height: 12),
          Text(title, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: Obsidian.ink)),
          const SizedBox(height: 4),
          Text(subtitle, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, color: Obsidian.inkMuted)),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            OutlinedButton(onPressed: onAction, child: Text(actionLabel!)),
          ],
        ],
      ),
    );
  }
}

/// Custom circular check toggle (feels like Things / Linear).
class CircleCheck extends StatelessWidget {
  final bool checked;
  final Color activeColor;
  final VoidCallback onTap;

  const CircleCheck({
    super.key,
    required this.checked,
    this.activeColor = Obsidian.accent,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Padding(
        padding: const EdgeInsets.all(2),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          width: 22,
          height: 22,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: checked ? activeColor : Colors.transparent,
            border: Border.all(
              color: checked ? activeColor : Obsidian.inkMuted,
              width: 1.5,
            ),
          ),
          child: checked
              ? const Icon(Icons.check_rounded, size: 14, color: Obsidian.bg)
              : null,
        ),
      ),
    );
  }
}
