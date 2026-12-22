CLASS ltc_test DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS setup.
    METHODS active_from FOR TESTING.
    METHODS remove FOR TESTING.
ENDCLASS.


CLASS ltc_test IMPLEMENTATION.
  METHOD setup.
    DATA items TYPE STANDARD TABLE OF zknown_item WITH EMPTY KEY.

    DELETE FROM zknown_item.
    items = VALUE #( ( id = 1 amount = 10 active = abap_true )
                     ( id = 2 amount = 20 active = abap_true )
                     ( id = 3 amount = 30 active = abap_false )
                     ( id = 4 amount = 5  active = abap_false ) ).
    INSERT zknown_item FROM TABLE @items.
  ENDMETHOD.

  METHOD active_from.
    cl_abap_unit_assert=>assert_equals( exp = VALUE zcl_known_sql=>ids( ( 2 ) ) act = zcl_known_sql=>active_from( 15 ) ).
  ENDMETHOD.

  METHOD remove.
    zcl_known_sql=>remove( 1 ).
    SELECT COUNT( * ) FROM zknown_item INTO @DATA(count).
    cl_abap_unit_assert=>assert_equals( exp = 3 act = count ).
  ENDMETHOD.
ENDCLASS.
