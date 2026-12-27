<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */

$routes->get('/', 'Home::index');

$routes->group('api', ['filter' => 'cors'], static function ($routes) {

    $routes->get('v1/health', 'Api\V1\Health::index');

    $routes->get('v1/events', 'Api\V1\Events::index');
    $routes->get('v1/events/(:segment)', 'Api\V1\Events::show/$1');
    $routes->post('v1/checkout', 'Api\V1\Checkout::create');
    $routes->post('v1/checkout/notification', 'Api\V1\Checkout::notification');
    $routes->get('v1/checkout/(:segment)', 'Api\V1\Checkout::status/$1');
    $routes->get('v1/my-tickets', 'Api\V1\Checkout::myTickets');

    $routes->options('(:any)', static function () {
        return service('response')->setStatusCode(204);
    });

    $routes->group('v1/auth', static function ($routes) {
        $routes->post('register', 'api\V1\Auth::register');
        $routes->post('login', 'Api\V1\Auth::login');
        $routes->get('me', 'Api\V1\Auth::me');
        $routes->post('logout', 'Api\V1\Auth::logout');
    });
});