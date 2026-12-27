<?php
/**
 * Plugin Name:       RouterHouse Swap
 * Plugin URI:        https://docs.routerhouse.xyz/wordpress/
 * Description:       A token swap box for your site, by RouterHouse by Gully Core. Add the "RouterHouse Swap" block, the [routerhouse_swap] shortcode, or a Buy button for your coin with [routerhouse_buy]. The visitor's own wallet signs every swap; this plugin holds no keys.
 * Version:           0.2.1
 * Requires at least: 6.1
 * Requires PHP:      7.4
 * Author:            Gully Labs
 * Author URI:        https://routerhouse.xyz
 * License:           MIT
 * License URI:       https://opensource.org/licenses/MIT
 * Text Domain:       routerhouse-swap
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const ROUTERHOUSE_SWAP_VERSION = '0.2.1';
// The widget this plugin ships (assets/routerhouse-widget.js) is byte-identical to the hosted, version-pinned file:
const ROUTERHOUSE_SWAP_HOSTED_URL = 'https://routerhouse.xyz/sdk/0.4.6/routerhouse-widget.js';
const ROUTERHOUSE_SWAP_INTEGRITY  = 'sha384-xPsiHWuEldTBKLEKAM6pKYcB7Sd//YpY17fa4DBl52RSZgO8IYUmPtmAbigneWY8';

/** Chains the swap box can open on: id => name. */
function routerhouse_swap_chains() {
	return array(
		8453  => 'Base',
		56    => 'BNB Chain',
		4663  => 'Robinhood Chain',
		99901 => 'Kinetiq Elysium',
	);
}

/**
 * Clean attributes for the <routerhouse-swap> element. A chain or token left out gets the default; one that is set but not
 * known is handed on as it is, so the box says it is not available. It never becomes another chain or token.
 */
function routerhouse_swap_clean( $atts ) {
	$atts  = is_array( $atts ) ? $atts : array();
	$word  = function ( $v ) {
		$v = substr( preg_replace( '/[^0-9A-Za-z.\-]/', '', (string) $v ), 0, 64 );
		return '' === $v ? 'unknown' : $v;
	};
	$chain = isset( $atts['chain'] ) && '' !== trim( (string) $atts['chain'] ) ? $word( $atts['chain'] ) : '8453';
	$chain = ctype_digit( $chain ) ? (int) $chain : $chain;
	$token = function ( $v, $fallback ) use ( $word ) {
		$v = is_string( $v ) ? trim( $v ) : '';
		return '' === $v ? $fallback : $word( $v );
	};
	$out = array(
		'chain' => (string) $chain,
		'sell'  => $token( $atts['sell'] ?? '', 56 === $chain ? 'BNB' : ( 99901 === $chain ? 'HYPE' : 'ETH' ) ),
		'buy'   => $token( $atts['buy'] ?? '', 4663 === $chain ? 'USDG' : ( 56 === $chain ? 'USDT' : 'USDC' ) ),
		'theme' => in_array( $atts['theme'] ?? '', array( 'dark', 'light', 'auto' ), true ) ? $atts['theme'] : 'auto',
	);
	if ( isset( $atts['amount'] ) && preg_match( '/^\d{1,18}(\.\d{1,18})?$/', (string) $atts['amount'] ) ) {
		$out['amount'] = (string) $atts['amount'];
	}
	if ( isset( $atts['accent'] ) && preg_match( '/^#[0-9a-fA-F]{6}$/', (string) $atts['accent'] ) ) {
		$out['accent'] = (string) $atts['accent'];
	}
	// lock="buy": visitors cannot change the coin bought (your coin); lock="pair": nor the coin they pay with
	if ( in_array( $atts['lock'] ?? '', array( 'buy', 'pair' ), true ) ) {
		$out['lock'] = $atts['lock'];
	}
	// the coin card (price, market cap, liquidity, 24 h chart): on with a lock; facts="on" / "off" to choose
	if ( in_array( $atts['facts'] ?? '', array( 'on', 'off' ), true ) ) {
		$out['facts'] = $atts['facts'];
	}
	if ( 'off' === ( $atts['share'] ?? '' ) ) {
		$out['share'] = 'off';
	}
	return $out;
}

/** The markup of one Buy button: [routerhouse_buy chain="8453" buy="0x..."]. It opens the swap box with the pair fixed. */
function routerhouse_buy_markup( $atts ) {
	$c   = routerhouse_swap_clean( $atts );
	$out = array( 'chain' => $c['chain'], 'buy' => $c['buy'], 'theme' => $c['theme'] );
	if ( isset( $c['accent'] ) ) {
		$out['accent'] = $c['accent'];
	}
	if ( isset( $atts['label'] ) && is_string( $atts['label'] ) && '' !== trim( $atts['label'] ) ) {
		$out['label'] = mb_substr( wp_strip_all_tags( $atts['label'] ), 0, 40 );
	}
	$html = '<routerhouse-buy';
	foreach ( $out as $k => $v ) {
		$html .= ' ' . $k . '="' . esc_attr( $v ) . '"';
	}
	return $html . '></routerhouse-buy>';
}

/** The markup of one swap box. */
function routerhouse_swap_markup( $atts ) {
	$html = '<routerhouse-swap';
	foreach ( routerhouse_swap_clean( $atts ) as $k => $v ) {
		$html .= ' ' . $k . '="' . esc_attr( $v ) . '"';
	}
	return '<div class="routerhouse-swap-wrap">' . $html . '></routerhouse-swap></div>';
}

/** Where the widget script comes from: the copy inside this plugin (default) or the hosted file with its hash. */
function routerhouse_swap_source() {
	return 'hosted' === get_option( 'routerhouse_swap_source', 'bundled' ) ? 'hosted' : 'bundled';
}

function routerhouse_swap_register_script() {
	if ( 'hosted' === routerhouse_swap_source() ) {
		wp_register_script( 'routerhouse-swap-widget', ROUTERHOUSE_SWAP_HOSTED_URL, array(), null, true ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the path is version-pinned
	} else {
		wp_register_script( 'routerhouse-swap-widget', plugins_url( 'assets/routerhouse-widget.js', __FILE__ ), array(), ROUTERHOUSE_SWAP_VERSION, true );
	}
}
add_action( 'wp_enqueue_scripts', 'routerhouse_swap_register_script' );

/** Adds integrity + crossorigin to the hosted script tag, and defer to both. */
function routerhouse_swap_script_tag( $tag, $handle ) {
	if ( 'routerhouse-swap-widget' !== $handle ) {
		return $tag;
	}
	$extra = ' defer';
	if ( 'hosted' === routerhouse_swap_source() ) {
		$extra .= ' integrity="' . esc_attr( ROUTERHOUSE_SWAP_INTEGRITY ) . '" crossorigin="anonymous"';
	}
	return str_replace( ' src=', $extra . ' src=', $tag );
}
add_filter( 'script_loader_tag', 'routerhouse_swap_script_tag', 10, 2 );

function routerhouse_swap_shortcode( $atts ) {
	wp_enqueue_script( 'routerhouse-swap-widget' );
	return routerhouse_swap_markup( $atts );
}
add_shortcode( 'routerhouse_swap', 'routerhouse_swap_shortcode' );

function routerhouse_buy_shortcode( $atts ) {
	wp_enqueue_script( 'routerhouse-swap-widget' );
	return routerhouse_buy_markup( $atts );
}
add_shortcode( 'routerhouse_buy', 'routerhouse_buy_shortcode' );

function routerhouse_swap_init() {
	register_block_type(
		__DIR__ . '/block',
		array(
			'render_callback' => 'routerhouse_swap_shortcode',
		)
	);
	register_setting(
		'reading',
		'routerhouse_swap_source',
		array(
			'type'              => 'string',
			'default'           => 'bundled',
			'sanitize_callback' => function ( $v ) {
				return 'hosted' === $v ? 'hosted' : 'bundled';
			},
		)
	);
}
add_action( 'init', 'routerhouse_swap_init' );

function routerhouse_swap_admin_init() {
	add_settings_field(
		'routerhouse_swap_source',
		esc_html__( 'RouterHouse Swap script', 'routerhouse-swap' ),
		function () {
			$v = routerhouse_swap_source();
			echo '<select name="routerhouse_swap_source" id="routerhouse_swap_source">';
			echo '<option value="bundled"' . selected( $v, 'bundled', false ) . '>' . esc_html__( 'From this plugin (default)', 'routerhouse-swap' ) . '</option>';
			echo '<option value="hosted"' . selected( $v, 'hosted', false ) . '>' . esc_html__( 'From routerhouse.xyz, checked by hash', 'routerhouse-swap' ) . '</option>';
			echo '</select><p class="description">' . esc_html__( 'Both are the same file. The swap box asks api.routerhouse.xyz for quotes; the visitor signs in their own wallet.', 'routerhouse-swap' ) . '</p>';
		},
		'reading'
	);
}
add_action( 'admin_init', 'routerhouse_swap_admin_init' );
