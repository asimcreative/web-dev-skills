# Team card widget: tested example

Tested with Elementor 4.4.4 on WordPress 7.2. A saved page with a script in the name, `script` as the tag, a `javascript:` link and an `onclick` custom attribute rendered as escaped text inside a `div`, with an empty `href` and the `onclick` dropped.

## Main plugin file

```php
<?php
/**
 * Plugin Name: Acme Widgets
 * Requires Plugins: elementor
 * Requires PHP: 7.4
 * Text Domain: acme-widgets
 */

defined( 'ABSPATH' ) || exit;

add_action( 'elementor/widgets/register', function ( $widgets_manager ) {
	require_once __DIR__ . '/widgets/class-acme-team-card.php';
	$widgets_manager->register( new Acme_Team_Card() );
} );

add_action( 'elementor/elements/categories_registered', function ( $elements_manager ) {
	$elements_manager->add_category( 'acme', array( 'title' => esc_html__( 'Acme', 'acme-widgets' ) ) );
} );

add_action( 'wp_enqueue_scripts', function () {
	wp_register_style( 'acme-team-card', plugins_url( 'assets/team-card.css', __FILE__ ), array(), '1.0.0' );
} );
```

## widgets/class-acme-team-card.php

```php
<?php
defined( 'ABSPATH' ) || exit;

use Elementor\Controls_Manager;
use Elementor\Utils;
use Elementor\Widget_Base;

class Acme_Team_Card extends Widget_Base {

	public function get_name() {
		return 'acme-team-card'; // Stored in every saved page. Never rename it.
	}

	public function get_title() {
		return esc_html__( 'Team card', 'acme-widgets' );
	}

	public function get_icon() {
		return 'eicon-person';
	}

	public function get_categories() {
		return array( 'acme' );
	}

	public function get_style_depends(): array {
		return array( 'acme-team-card' );
	}

	public function has_widget_inner_wrapper(): bool {
		return false;
	}

	protected function is_dynamic_content(): bool {
		return false; // Same output for every visitor, so it may be cached.
	}

	protected function register_controls() {
		$this->start_controls_section( 'section_content', array( 'label' => esc_html__( 'Person', 'acme-widgets' ) ) );
		$this->add_control( 'person', array(
			'label'   => esc_html__( 'Name', 'acme-widgets' ),
			'type'    => Controls_Manager::TEXT,
			'default' => esc_html__( 'Full name', 'acme-widgets' ),
			'dynamic' => array( 'active' => true ),
		) );
		$this->add_control( 'person_tag', array(
			'label'   => esc_html__( 'HTML tag', 'acme-widgets' ),
			'type'    => Controls_Manager::SELECT,
			'options' => array( 'h2' => 'H2', 'h3' => 'H3', 'p' => 'p' ),
			'default' => 'h3',
		) );
		$this->add_control( 'link', array(
			'label' => esc_html__( 'Profile link', 'acme-widgets' ),
			'type'  => Controls_Manager::URL,
		) );
		$this->end_controls_section();

		$this->start_controls_section( 'section_style', array(
			'label' => esc_html__( 'Name', 'acme-widgets' ),
			'tab'   => Controls_Manager::TAB_STYLE,
		) );
		$this->add_control( 'person_color', array(
			'label'     => esc_html__( 'Color', 'acme-widgets' ),
			'type'      => Controls_Manager::COLOR,
			'selectors' => array( '{{WRAPPER}} .acme-team-card__name' => 'color: {{VALUE}};' ),
		) );
		$this->end_controls_section();
	}

	protected function render() {
		$settings = $this->get_settings_for_display();
		if ( '' === trim( (string) $settings['person'] ) ) {
			return;
		}

		$tag  = Utils::validate_html_tag( $settings['person_tag'] );
		$name = esc_html( $settings['person'] );

		if ( ! empty( $settings['link']['url'] ) ) {
			$this->add_link_attributes( 'link', $settings['link'] );
			$name = '<a ' . $this->get_render_attribute_string( 'link' ) . '>' . $name . '</a>';
		}

		// $tag comes from an allow list; $name and its attributes are escaped above.
		printf( '<%1$s class="acme-team-card__name">%2$s</%1$s>', $tag, $name );
	}

	protected function content_template() {
		?>
		<#
		if ( ! settings.person ) {
			return;
		}
		const tag = elementor.helpers.validateHTMLTag( settings.person_tag );
		#>
		<{{{ tag }}} class="acme-team-card__name">
			<# if ( settings.link && settings.link.url ) { #>
				<a href="{{ elementor.helpers.sanitizeUrl( settings.link.url ) }}">{{ settings.person }}</a>
			<# } else { #>
				{{ settings.person }}
			<# } #>
		</{{{ tag }}}>
		<?php
	}
}
```
