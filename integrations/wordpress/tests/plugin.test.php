<?php
// php integrations/wordpress/tests/plugin.test.php  (PHP 7.4+; WordPress functions are small stand-ins)
define( 'ABSPATH', '/' );
$GLOBALS['opt'] = array(); $GLOBALS['reg'] = array(); $GLOBALS['enq'] = array(); $GLOBALS['hooks'] = array();
function add_action( $h, $f ) { $GLOBALS['hooks'][ $h ][] = $f; }
function add_filter( $h, $f ) { $GLOBALS['hooks'][ $h ][] = $f; }
function add_shortcode() {}
function esc_attr( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES ); }
function get_option( $k, $d = false ) { return $GLOBALS['opt'][ $k ] ?? $d; }
function wp_strip_all_tags( $s ) { return strip_tags( (string) $s ); }
function plugins_url( $p ) { return 'https://site.example/wp-content/plugins/routerhouse-swap/' . $p; }
function wp_register_script( $h, $src, $deps, $ver ) { $GLOBALS['reg'][ $h ] = array( $src, $ver ); }
function wp_enqueue_script( $h ) { $GLOBALS['enq'][] = $h; }
require __DIR__ . '/../routerhouse-swap/routerhouse-swap.php';

$fail = 0;
function ok( $c, $m ) { global $fail; if ( $c ) { echo "ok   $m\n"; } else { echo "FAIL $m\n"; $fail++; } }

$m = routerhouse_swap_shortcode( array( 'chain' => '56' ) );
ok( strpos( $m, '<routerhouse-swap chain="56" sell="BNB" buy="USDT" theme="auto">' ) !== false, 'BNB Chain defaults' );
ok( in_array( 'routerhouse-swap-widget', $GLOBALS['enq'], true ), 'the shortcode enqueues the widget' );
$m = routerhouse_swap_markup( array( 'chain' => '8453', 'sell' => '"><script>', 'buy' => '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'theme' => 'pink', 'amount' => '1e9', 'accent' => 'red' ) );
ok( strpos( $m, 'chain="8453" sell="script" buy="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" theme="auto"></routerhouse-swap>' ) !== false, 'bad values are cleaned, an address is kept: ' . $m );
ok( strpos( $m, '<script' ) === false && strpos( $m, 'amount' ) === false && strpos( $m, 'accent' ) === false, 'nothing unchecked reaches the page' );
ok( strpos( routerhouse_swap_markup( array( 'amount' => '0.5', 'accent' => '#FD7716', 'theme' => 'dark', 'chain' => 4663 ) ), 'chain="4663" sell="ETH" buy="USDG" theme="dark" amount="0.5" accent="#FD7716"' ) !== false, 'amount, accent, Robinhood defaults' );
ok( strpos( $m, 'api-key' ) === false, 'no API key is ever written into a page' );
ok( strpos( routerhouse_swap_markup( array( 'chain' => '8453', 'buy' => '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'lock' => 'buy', 'facts' => 'on', 'share' => 'off' ) ), 'lock="buy" facts="on" share="off"' ) !== false, 'lock, facts and share pass through' );
ok( strpos( routerhouse_swap_markup( array( 'lock' => 'everything', 'facts' => 'maybe' ) ), 'lock=' ) === false, 'unknown lock / facts values are dropped' );
// an unknown chain or token is handed on, so the box says it is not available; it never becomes Base, ETH or USDC
foreach ( array( 'solana', '137', 'xyz', '"' ) as $c ) {
	$u = routerhouse_swap_markup( array( 'chain' => $c ) ) . routerhouse_buy_shortcode( array( 'chain' => $c, 'buy' => 'USDC' ) );
	ok( strpos( $u, '8453' ) === false && substr_count( $u, 'chain="' . ( '"' === $c ? 'unknown' : $c ) . '"' ) === 2, 'chain ' . $c . ' never becomes Base' );
}
$mint = 'pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn';
ok( strpos( routerhouse_swap_markup( array( 'buy' => $mint, 'sell' => 'ETHH' ) ), 'sell="ETHH" buy="' . $mint . '"' ) !== false, 'an unknown token never becomes USDC or ETH' );
ok( strpos( routerhouse_swap_markup( array() ), 'chain="8453" sell="ETH" buy="USDC"' ) !== false, 'nothing set: Base, ETH, USDC' );
$b = routerhouse_buy_shortcode( array( 'chain' => '8453', 'buy' => '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'label' => '<b>Get MOON</b>', 'theme' => 'light' ) );
ok( $b === '<routerhouse-buy chain="8453" buy="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" theme="light" label="Get MOON"></routerhouse-buy>', 'buy button markup: ' . $b );

routerhouse_swap_register_script();
ok( $GLOBALS['reg']['routerhouse-swap-widget'][0] === 'https://site.example/wp-content/plugins/routerhouse-swap/assets/routerhouse-widget.js', 'bundled by default' );
$tag = routerhouse_swap_script_tag( '<script src="x"></script>', 'routerhouse-swap-widget' );
ok( $tag === '<script defer src="x"></script>', 'bundled: defer, no integrity' );
$GLOBALS['opt']['routerhouse_swap_source'] = 'hosted';
routerhouse_swap_register_script();
ok( $GLOBALS['reg']['routerhouse-swap-widget'][0] === ROUTERHOUSE_SWAP_HOSTED_URL, 'hosted when chosen' );
$tag = routerhouse_swap_script_tag( '<script src="x"></script>', 'routerhouse-swap-widget' );
ok( strpos( $tag, 'integrity="' . ROUTERHOUSE_SWAP_INTEGRITY . '" crossorigin="anonymous"' ) !== false, 'hosted: integrity + crossorigin' );
ok( routerhouse_swap_script_tag( '<script src="y"></script>', 'other' ) === '<script src="y"></script>', 'other scripts untouched' );

$f = __DIR__ . '/../routerhouse-swap/assets/routerhouse-widget.js';
if ( file_exists( $f ) ) {
	ok( 'sha384-' . base64_encode( hash( 'sha384', file_get_contents( $f ), true ) ) === ROUTERHOUSE_SWAP_INTEGRITY, 'the bundled widget is the pinned hosted file, byte for byte' );
} else {
	echo "skip bundled widget hash (run node integrations/wordpress/build.mjs first)\n";
}
echo $fail ? "FAILED $fail\n" : "ALL PASS\n";
exit( $fail ? 1 : 0 );
