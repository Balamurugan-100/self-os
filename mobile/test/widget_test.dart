import 'package:flutter_test/flutter_test.dart';
import 'package:self_os/main.dart';

void main() {
  testWidgets('SelfOS app boots cleanly', (WidgetTester tester) async {
    await tester.pumpWidget(const SelfOSApp());
    expect(find.byType(SelfOSApp), findsOneWidget);
  });
}
